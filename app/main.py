from fastapi import FastAPI, UploadFile, File, Form, HTTPException, BackgroundTasks
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
import os
import shutil
import asyncio
from .gigafile_client import GigaFileClient
from .email_service import EmailService

app = FastAPI(title="GigaFile Proxy", description="Premium wrapper for GigaFile.nu")

# Services
gigafile_client = GigaFileClient()
email_service = EmailService(
    smtp_server=os.getenv("SMTP_SERVER", "smtp.gmail.com"),
    smtp_port=int(os.getenv("SMTP_PORT", 587)),
    username=os.getenv("SMTP_USER", ""),
    password=os.getenv("SMTP_PASSWORD", "")
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount static files
app.mount("/static", StaticFiles(directory="app/static"), name="static")

@app.get("/")
async def read_root():
    return FileResponse('app/static/index.html')

@app.post("/upload")
async def upload_file(
    file: UploadFile = File(...),
    retention_days: int = Form(5),
    email: str = Form(None),
    background_tasks: BackgroundTasks = None
):
    # 1. Save to temp file locally (buffer)
    # We need this because we need random access or at least reliable chunking for GigaFile
    temp_dir = "data/temp"
    os.makedirs(temp_dir, exist_ok=True)
    temp_path = os.path.join(temp_dir, file.filename)
    
    try:
        with open(temp_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
            
        # 2. Upload to GigaFile
        # Run blocking sync upload in thread pool
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(
            None, 
            gigafile_client.upload_file_sync, 
            temp_path, 
            file.filename, 
            retention_days
        )
        
        if not result or 'url' not in result:
            raise HTTPException(status_code=502, detail="GigaFile upload failed")
            
        gigafile_url = result['url']
        delete_key = result.get('delkey', '')
        expiry = result.get('d_expiry', '')

        # 3. Send Email (Optional)
        if email:
            subject = "GigaFile Upload Complete"
            body = f"File: {file.filename}\nURL: {gigafile_url}\nDelete Key: {delete_key}\nExpires: {expiry}"
            background_tasks.add_task(email_service.send_email, email, subject, body)

        return {
            "status": "success",
            "filename": file.filename,
            "download_url": gigafile_url, # Direct link to GigaFile
            "delete_key": delete_key,
            "expiry_date": expiry
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        # Cleanup temp file
        if os.path.exists(temp_path):
            os.remove(temp_path)

@app.get("/health")
async def health_check():
    return {"status": "ok"}
