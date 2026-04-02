import base64
import json
import numpy as np
import cv2
import os
import tempfile
from fastapi import FastAPI, WebSocket, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from rppg_processor import RPPGProcessor

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

processor = RPPGProcessor(fps=30)

@app.post("/upload")
async def upload_video(file: UploadFile = File(...)):
    with tempfile.NamedTemporaryFile(delete=False, suffix=".mp4") as temp:
        temp.write(await file.read())
        temp_path = temp.name

    try:
        cap = cv2.VideoCapture(temp_path)
        fps = cap.get(cv2.CAP_PROP_FPS)
        if fps <= 0 or np.isnan(fps):
            fps = 30.0
            
        batch_processor = RPPGProcessor(fps=int(fps))
        batch_processor.window_size = 9999999 # keep all frames
        
        frame_count = 0
        while cap.isOpened():
            ret, frame = cap.read()
            if not ret:
                break
                
            batch_processor.add_frame(frame)
            frame_count += 1
            if frame_count > fps * 60: # Max 60 seconds
                break

        cap.release()
        
        # Avoid crashing if no frames had faces
        if len(batch_processor.rgb_buffer) < 30:
            return {"error": "Could not detect face consistently.", "confidence": 0}
            
        metrics = batch_processor.calculate_metrics()
        return metrics
    finally:
        if os.path.exists(temp_path):
            os.remove(temp_path)

@app.websocket("/ws/video")
async def video_endpoint(websocket: WebSocket):
    await websocket.accept()
    try:
        while True:
            data = await websocket.receive_text()
            payload = json.loads(data)
            
            # Decode frame
            encoded_data = payload['frame'].split(',')[1]
            np_arr = np.frombuffer(base64.b64decode(encoded_data), np.uint8)
            frame = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
            
            # Process & return metrics
            result = processor.process_frame(frame)
            if result:
                await websocket.send_json(result)
    except Exception as e:
        print(f"Connection closed: {e}")
