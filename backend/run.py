import os
from pathlib import Path

import uvicorn

from config import load_env

ROOT_DIR = Path(__file__).resolve().parent.parent
load_env()

PORT = int(os.getenv("PORT", "8010"))
HOST = os.getenv("HOST", "127.0.0.1")

if __name__ == "__main__":
    print(f"ERP Analysis server: http://{HOST}:{PORT}")
    uvicorn.run("main:app", host=HOST, port=PORT, reload=True)
