import cv2
import numpy as np
from scipy.signal import butter, filtfilt, find_peaks

class RPPGProcessor:
    def __init__(self, fps=30):
        self.fps = fps
        self.rgb_buffer = []
        self.window_size = fps * 10 # 10 second rolling window
        
        # Switched to OpenCV's built-in Haar Cascade to solve the MediaPipe Apple Silicon bug.
        # This is extremely lightweight, requires zero additional dependencies, and perfectly tracks faces!
        self.face_cascade = cv2.CascadeClassifier(cv2.data.haarcascades + 'haarcascade_frontalface_default.xml')
        
    def extract_roi(self, frame):
        # Convert to Grayscale for the Face detector
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        faces = self.face_cascade.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=5, minSize=(100, 100))
        
        if len(faces) == 0:
            return None
            
        # If there are multiple faces, pick the largest one (likely the user looking into the camera)
        faces = sorted(faces, key=lambda f: f[2]*f[3], reverse=True)
        x, y, w_box, h_box = faces[0]
        
        h, w, _ = frame.shape
        
        # Exclusively target the FOREHEAD (upper 10-30% of bounding box, centered)
        fh_y1 = max(0, int(y + h_box * 0.1))
        fh_y2 = int(y + h_box * 0.3)
        fh_x1 = max(0, int(x + w_box * 0.35))
        fh_x2 = min(w, int(x + w_box * 0.65))
        
        if fh_y1 >= fh_y2 or fh_x1 >= fh_x2:
             return None
             
        return frame[fh_y1:fh_y2, fh_x1:fh_x2]
        
    def add_frame(self, frame):
        roi = self.extract_roi(frame)
        if roi is None or roi.size == 0:
            return False
            
        b_mean, g_mean, r_mean = cv2.mean(roi)[:3]
        self.rgb_buffer.append([r_mean, g_mean, b_mean])
        return True

    def process_frame(self, frame):
        self.add_frame(frame)
        
        if len(self.rgb_buffer) > self.window_size:
            self.rgb_buffer.pop(0)
            
        if len(self.rgb_buffer) >= self.fps * 4: # Wait 4 seconds minimum
            return self.calculate_metrics()
        
        return {"status": "Calibrating", "progress": round(len(self.rgb_buffer)/(self.fps*4) * 100)}

    def calculate_metrics(self):
        data = np.array(self.rgb_buffer)
        
        if len(data) < 15:
            return {"error": "Not enough frames", "confidence": 0}
            
        r, g, b = data[:,0], data[:,1], data[:,2]
        
        if np.mean(r) == 0 or np.mean(g) == 0 or np.mean(b) == 0:
            return {"error": "Low light error", "confidence": 0}
            
        rn, gn, bn = r/np.mean(r), g/np.mean(g), b/np.mean(b)
        X = 3*rn - 2*gn
        Y = 1.5*rn + gn - 1.5*bn
        X, Y = X - np.mean(X), Y - np.mean(Y)
        alpha = np.std(X) / (np.std(Y) + 1e-6)
        S = X + alpha * Y
        
        nyq = 0.5 * self.fps
        b_filt, a_filt = butter(2, [0.7/nyq, 3.0/nyq], btype='band')
        
        try:
            filtered_S = filtfilt(b_filt, a_filt, S)
        except ValueError:
             return {"error": "Filter error", "confidence": 0}
        
        if np.var(filtered_S) < 1e-8:
             return {"error": "Signal zero-variance (Darkness/Blocked)", "confidence": 0}

        peaks, _ = find_peaks(filtered_S, distance=self.fps/3.0) 
        
        if len(peaks) < 3:
            return {"confidence": 0, "error": "Signal too noisy or heart rate < 40 BPM"}
            
        ibi_frames = np.diff(peaks)
        if len(ibi_frames) == 0:
            return {"confidence": 0, "error": "Insufficient peaks"}
            
        ibi_ms = (ibi_frames / self.fps) * 1000
        bpm = 60000 / np.mean(ibi_ms)
        
        if len(ibi_ms) > 1:
            rmssd = np.sqrt(np.mean(np.square(np.diff(ibi_ms))))
            sdnn = np.std(ibi_ms)
        else:
            rmssd = 0
            sdnn = 0
            
        stress_lvl = "High" if rmssd < 20 else ("Moderate" if rmssd < 45 else "Low")
        
        signal_variance = np.var(filtered_S)
        confidence = min(100, max(0, 100 - (signal_variance * 50)))
        
        if confidence < 35:
            return {"error": "Low signal quality (Motion/Light)", "confidence": confidence}
            
        waveform_len = min(len(filtered_S), self.fps * 3)
        
        return {
            "bpm": round(bpm, 1),
            "rmssd": round(rmssd, 1),
            "sdnn": round(sdnn, 1),
            "stress": stress_lvl,
            "confidence": round(confidence, 1),
            "waveform": filtered_S[-int(waveform_len):].tolist()
        }
