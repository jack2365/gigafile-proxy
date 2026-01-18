import requests
import re
import uuid
import math
import asyncio
import aiofiles
from fastapi import UploadFile, HTTPException

class GigaFileClient:
    def __init__(self):
        self.session = requests.Session()
        self.base_url = "https://gigafile.nu/"
        self.user_agent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        self.headers = {"User-Agent": self.user_agent}

    def _get_server(self):
        try:
            resp = self.session.get(self.base_url, headers=self.headers)
            resp.raise_for_status()
            match = re.search(r'var server = "(.+?)"', resp.text)
            if match:
                return match.group(1)
            raise Exception("Could not find GigaFile server")
        except Exception as e:
            print(f"Error getting server: {e}")
            raise HTTPException(status_code=502, detail="Failed to connect to GigaFile upstream")

    async def upload_stream(self, file: UploadFile, filename: str, retention_days: int = 5):
        try:
            # 1. Get Server (Blocking I/O in thread pool)
            loop = asyncio.get_event_loop()
            server = await loop.run_in_executor(None, self._get_server)
            
            # 2. Setup IDs
            token = uuid.uuid1().hex
            
            # 3. We don't know the exact size if streaming from connection, 
            #    BUT GigaFile expects 'chunks' count.
            #    If we can't get size, we might fail. 
            #    FastAPI UploadFile usually has size if it's spooled or in memory.
            #    If it's truly streaming from client, file.size might not be available or 0.
            
            #    Workaround: For this PoC, we might need to read the whole file to temp 
            #    OR valid approach: GigaFile likely uses chunks for progress. 
            #    We can try to upload with "unknown" chunks or just a high number?
            #    Actually, the protocol sends "chunk" index and "chunks" total.
            #    If we do strictly streaming proxy, we might need to buffer.
            
            #    Let's assume for now we save to temp file first (as per existing FileManager logic)
            #    THEN upload to GigaFile to ensure reliability.
            #    Or we read the Content-Length header from the request?
            
            #    Let's stick to: Save to temp -> Upload -> Delete temp.
            #    This is safer for "Proxy" reliability.
            pass 

        except Exception as e:
            raise e

    def upload_file_sync(self, file_path: str, filename: str, retention_days: int = 5):
        server = self._get_server()
        file_size = os.path.getsize(file_path)
        chunk_size = 1024 * 1024 * 5 # 5MB chunks
        chunks = math.ceil(file_size / chunk_size)
        token = uuid.uuid1().hex
        
        final_response = None
        
        with open(file_path, 'rb') as f:
            for i in range(chunks):
                chunk_data = f.read(chunk_size)
                
                fields = {
                    "id": token,
                    "name": filename,
                    "chunk": str(i),
                    "chunks": str(chunks),
                    "lifetime": str(retention_days),
                }
                
                files = {
                    "file": (filename, chunk_data, "application/octet-stream")
                }
                
                url = f"https://{server}/upload_chunk.php"
                # blocking request
                resp = self.session.post(url, data=fields, files=files, headers=self.headers)
                
                try:
                    data = resp.json()
                    if 'url' in data:
                        final_response = data
                except:
                    pass
        
        return final_response
import os
