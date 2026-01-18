import requests
import re
import uuid
import math
import asyncio
import os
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

    def create_zip(self, file_urls: list, dl_keys: list, zip_name: str, password: str = None, retention_days: str = "5"):
        try:
            # We need a server to hit. Usually it's the server of the first file or any active server.
            # We'll regex the server from the first URL
            if not file_urls:
                raise Exception("No file URLs provided")
            
            first_url = file_urls[0]
            server_match = re.search(r'https://(.+?)\.gigafile\.nu/', first_url)
            if server_match:
                server = server_match.group(1) + ".gigafile.nu"
            else:
                # Fallback to fetching a fresh one
                server = self._get_server()

            url = f"https://{server}/matomete_get_url.php"
            
            data = {
                "file_name": zip_name,
                "dlkey": password if password else "",
                "lifetime": str(retention_days)
            }
            
            # Prepare payload
            payload = []
            for k, v in data.items():
                payload.append((k, v))
            
            for u in file_urls:
                payload.append(('urls[]', u))
            
            for k in dl_keys:
                payload.append(('dlkeys[]', k))
                
            resp = self.session.post(url, data=payload, headers=self.headers)
            resp.raise_for_status()
            
            # Response is JSON: {"url": "...", "delkey": "...", "file_name": "..."}
            return resp.json()

        except Exception as e:
            print(f"Error creating zip: {e}")
            raise HTTPException(status_code=502, detail="Failed to create zip on GigaFile")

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

    def send_email(self, file_urls: list, file_names: list, file_dl_keys: list, file_del_keys: list, recipient_email: str, memo: str = ""):
        try:
            # Resolve server from first URL
            if not file_urls:
                 return False
                 
            first_url = file_urls[0]
            server_match = re.search(r'https://(.+?)\.gigafile\.nu/', first_url)
            if server_match:
                server = server_match.group(1) + ".gigafile.nu"
            else:
                server = self._get_server()
            
            url = f"https://{server}/send_mail.php"
            
            # Construct 'files' structure expected by GigaFile
            # files[0][url], files[0][dlkey], etc.
            
            payload = {
                "memo": memo,
                "addr": recipient_email
            }
            
            # requests handles nested dicts/lists in data? No, usually needs manual formatting for PHP arrays if not JSON.
            # GigaFile likely expects standard form-data with array keys: files[0][url]
            
            data_payload = []
            data_payload.append(("memo", memo))
            data_payload.append(("addr", recipient_email))
            
            for i, (u, n, k, d) in enumerate(zip(file_urls, file_names, file_dl_keys, file_del_keys)):
                 data_payload.append((f"files[{i}][url]", u))
                 data_payload.append((f"files[{i}][name]", n))
                 data_payload.append((f"files[{i}][dlkey]", k if k else ""))
                 data_payload.append((f"files[{i}][delkey]", d))
            
            # We assume no 'matomete' (zip) for individual emails, or frontend handles it as a "file"
            
            resp = self.session.post(url, data=data_payload, headers=self.headers)
            resp.raise_for_status()
            
            return resp.status_code == 200

        except Exception as e:
            print(f"Error sending email: {e}")
            raise HTTPException(status_code=502, detail="Failed to send email via GigaFile")
