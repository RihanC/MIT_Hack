#!/bin/bash

echo "=========================================="
echo " Starting rPPG Stress Monitor System "
echo "=========================================="

# 1. Start Backend
echo "[1/2] Starting FastAPI Backend on port 8000..."
source venv/bin/activate
uvicorn main:app --host 127.0.0.1 --port 8000 &
BACKEND_PID=$!

# 2. Start Frontend
echo "[2/2] Starting Vite Frontend..."
cd rppg-client
npm run dev -- --open &
FRONTEND_PID=$!

# Handle exit
cleanup() {
    echo ""
    echo "Shutting down rPPG Monitor..."
    kill $BACKEND_PID
    kill $FRONTEND_PID
    exit 0
}

trap cleanup SIGINT SIGTERM

echo "=========================================="
echo " System running! Press Ctrl+C to stop."
echo "=========================================="
wait
