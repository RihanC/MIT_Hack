import React, { useRef, useEffect, useState } from 'react';
import Webcam from 'react-webcam';
import { AreaChart, Area, ResponsiveContainer, YAxis } from 'recharts';
import { Camera, Upload, Activity, AlertCircle } from 'lucide-react';

export default function App() {
  const webcamRef = useRef(null);
  const ws = useRef(null);
  const [data, setData] = useState({});
  const [mode, setMode] = useState('live'); // 'live' or 'upload'
  const [uploading, setUploading] = useState(false);
  const [videoPreview, setVideoPreview] = useState(null);

  useEffect(() => {
    if (mode !== 'live') {
      if (ws.current) ws.current.close();
      return;
    }

    ws.current = new WebSocket("ws://127.0.0.1:8000/ws/video");
    ws.current.onmessage = (event) => setData(JSON.parse(event.data));

    const interval = setInterval(() => {
      if (webcamRef.current && ws.current?.readyState === WebSocket.OPEN) {
        const frame = webcamRef.current.getScreenshot();
        if (frame) ws.current.send(JSON.stringify({ frame }));
      }
    }, Math.floor(1000 / 30));

    return () => {
        clearInterval(interval);
        if (ws.current) ws.current.close();
    };
  }, [mode]);

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setVideoPreview(URL.createObjectURL(file));
    setUploading(true);
    setData({ status: "Processing entire video...", progress: "0" });

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch('http://127.0.0.1:8000/upload', {
        method: 'POST',
        body: formData,
      });
      const result = await response.json();
      setData(result);
    } catch (err) {
      setData({ error: "Failed to process video.", confidence: 0 });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white p-4 md:p-8 font-sans selection:bg-emerald-500/30">
      <div className="max-w-5xl mx-auto space-y-8">
        
        <header className="flex flex-col md:flex-row justify-between items-center border-b border-slate-800 pb-6 gap-4">
          <div>
            <h1 className="text-4xl font-extrabold tracking-tight mb-1">
              <span className="bg-gradient-to-r from-emerald-400 to-cyan-400 bg-clip-text text-transparent">
                VitalsCapture
              </span> rPPG
            </h1>
            <p className="text-slate-400 text-sm">Contact-Free Cardiac Stress Analysis</p>
          </div>
          
          <div className="flex bg-slate-900 border border-slate-800 rounded-xl p-1 gap-1">
             <button 
                onClick={() => { setMode('live'); setData({}); setVideoPreview(null); }}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${mode === 'live' ? 'bg-slate-800 text-emerald-400' : 'text-slate-500 hover:text-slate-300'}`}>
                <Camera size={16} /> Live Camera
             </button>
             <button 
                onClick={() => { setMode('upload'); setData({}); }}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${mode === 'upload' ? 'bg-slate-800 text-blue-400' : 'text-slate-500 hover:text-slate-300'}`}>
                <Upload size={16} /> Upload Video
             </button>
          </div>
        </header>

        <main className="grid grid-cols-1 lg:grid-cols-5 gap-8">
          
          {/* Visual Input Panel */}
          <div className="lg:col-span-3 relative rounded-3xl overflow-hidden border border-slate-800 bg-slate-900 shadow-2xl shadow-emerald-900/10 transition-all duration-300 hover:border-slate-700 aspect-[4/3] flex flex-col items-center justify-center">
            
            {mode === 'live' ? (
              <>
                  <Webcam 
                      ref={webcamRef} 
                      screenshotFormat="image/jpeg" 
                      videoConstraints={{ facingMode: "user" }} 
                      className="w-full h-full object-cover"
                      mirrored={true}
                  />
                  {!data.error && !data.status && (
                    <div className="absolute top-[20%] left-[30%] w-[40%] h-[30%] border border-emerald-500/30 rounded-xl pointer-events-none shadow-[0_0_20px_rgba(16,185,129,0.1)]"></div>
                  )}
              </>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center relative">
                 {videoPreview ? (
                    <video src={videoPreview} className="absolute inset-0 w-full h-full object-cover opacity-50" controls={false} loop autoPlay muted />
                 ) : (
                    <div className="border-2 border-dashed border-slate-700 rounded-3xl w-full h-full flex flex-col items-center justify-center bg-slate-900/50 hover:bg-slate-800/50 transition-colors z-10">
                        <Upload size={48} className="text-slate-600 mb-4" />
                        <p className="text-slate-400 font-medium mb-2">Select a video file to analyze</p>
                        <p className="text-slate-600 text-sm mb-6">Best results: 30s-60s, good lighting, steady face</p>
                        <input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={handleFileUpload} className="hidden" id="video-upload" />
                        <label htmlFor="video-upload" className="bg-blue-600 hover:bg-blue-500 text-white px-6 py-2 rounded-full font-medium cursor-pointer transition-colors shadow-lg shadow-blue-900/50">
                           Browse Files
                        </label>
                    </div>
                 )}
                 {uploading && (
                    <div className="absolute inset-0 bg-slate-950/80 flex flex-col items-center justify-center backdrop-blur-sm z-20">
                       <Activity size={48} className="text-blue-500 animate-pulse mb-4" />
                       <h3 className="text-xl font-bold bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent">Processing Video Frames</h3>
                       <p className="text-slate-400 mt-2">This may take a moment depending on video length...</p>
                    </div>
                 )}
              </div>
            )}
            
            {/* Live Status Overlay */}
            {mode === 'live' && (
                <div className="absolute top-4 left-4 right-4 flex justify-between items-start pointer-events-none">
                  {data.error ? (
                    <div className="bg-red-500/20 backdrop-blur-md text-red-400 px-4 py-2 rounded-full text-sm font-semibold border border-red-500/30 shadow-lg animate-pulse">
                      ⚠️ {data.error}
                    </div>
                  ) : data.status ? (
                    <div className="bg-blue-500/20 backdrop-blur-md text-blue-400 px-4 py-2 rounded-full text-sm font-semibold border border-blue-500/30 shadow-lg">
                      🔄 {data.status} ({data.progress}%)
                    </div>
                  ) : (
                    <div className="bg-emerald-500/20 backdrop-blur-md text-emerald-400 px-4 py-2 rounded-full text-sm font-semibold border border-emerald-500/30 shadow-lg flex items-center gap-2">
                      <span className="relative flex h-3 w-3">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                      </span>
                      Signal Locked (Quality: {data.confidence}%)
                    </div>
                  )}
                </div>
            )}
          </div>

          {/* Metrics Panel */}
          <div className="lg:col-span-2 flex flex-col gap-4">
            {data.error && mode === 'upload' && (
                <div className="bg-red-950/50 border border-red-900/50 rounded-3xl p-6 flex flex-col items-center justify-center text-center">
                    <AlertCircle size={48} className="text-red-500 mb-4" />
                    <h3 className="text-red-400 font-bold text-lg mb-2">Analysis Failed</h3>
                    <p className="text-red-300/80 text-sm">{data.error}</p>
                </div>
            )}
            
            {(!data.error || mode === 'live') && (
                <>
                    <MetricCard 
                        title="Heart Rate" 
                        value={data.bpm ? data.bpm.toFixed(1) : "--"} 
                        unit="BPM" 
                        color="text-red-400" 
                    />
                    <MetricCard 
                        title="Heart Rate Variability" 
                        value={data.rmssd ? data.rmssd.toFixed(1) : "--"} 
                        unit="ms (RMSSD)" 
                        color="text-blue-400" 
                    />
                    
                    <div className="p-6 bg-slate-900 border border-slate-800 rounded-3xl shadow-lg flex-1 flex flex-col justify-center transition-all hover:bg-slate-800/50 relative overflow-hidden">
                        <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
                            <Activity size={120} />
                        </div>
                        <h3 className="text-slate-400 text-sm font-medium mb-1 tracking-wide uppercase">Cardiac Stress Status</h3>
                        {data.stress ? (
                            <>
                                <p className={`text-5xl font-black tracking-tight mt-2 ${
                                    data.stress === 'High' ? 'text-red-500' : 
                                    data.stress === 'Moderate' ? 'text-yellow-500' : 'text-emerald-500'
                                }`}>
                                    {data.stress}
                                </p>
                                <div className="mt-4 flex flex-col gap-1">
                                    <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                                        <div className={`h-full ${
                                            data.stress === 'High' ? 'bg-red-500 w-1/4' : 
                                            data.stress === 'Moderate' ? 'bg-yellow-500 w-2/4' : 'bg-emerald-500 w-3/4'
                                        }`}></div>
                                    </div>
                                    <p className="text-xs text-slate-500 mt-2 font-medium">Confidence Score: <span className="text-slate-400">{data.confidence}%</span></p>
                                </div>
                            </>
                        ) : (
                            <p className="text-4xl font-black tracking-tight mt-2 text-slate-600">Analyzing</p>
                        )}
                    </div>
                </>
            )}
          </div>
        </main>

        {/* Waveform */}
        {data.waveform && !data.error && (
          <div className="h-56 bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl relative overflow-hidden group">
            <div className="absolute top-4 left-6 z-10 flex items-center gap-3">
               <h3 className="text-slate-300 font-semibold tracking-wide flex items-center gap-2">
                 <Activity size={20} className="text-emerald-500" />
                 rPPG Plethysmogram
               </h3>
               <span className="bg-slate-800 text-slate-400 text-xs px-2 py-1 rounded font-mono border border-slate-700">0.7-3.0 Hz Bandpass</span>
            </div>
            
            <ResponsiveContainer width="100%" height="100%" className="pt-8">
              <AreaChart data={data.waveform.map((val, idx) => ({ time: idx, val }))}>
                <YAxis domain={['auto', 'auto']} hide />
                <Area 
                    type="monotone" 
                    dataKey="val" 
                    stroke="#10b981" 
                    strokeWidth={3}
                    fill="#10b981" 
                    fillOpacity={0.15} 
                    isAnimationActive={mode === 'live'} 
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}

const MetricCard = ({ title, value, unit, color }) => (
  <div className="p-6 bg-slate-900 border border-slate-800 rounded-3xl shadow-lg transition-transform hover:-translate-y-1 duration-300 hover:shadow-emerald-900/5">
    <h3 className="text-slate-400 text-sm font-medium mb-3 tracking-wide uppercase">{title}</h3>
    <div className="flex items-baseline gap-2">
      <span className={`text-5xl font-black tracking-tighter ${color} drop-shadow-md`}>{value}</span>
      <span className="text-slate-500 font-semibold">{unit}</span>
    </div>
  </div>
);
