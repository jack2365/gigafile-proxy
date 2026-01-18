import requests
import os
import time

BASE_URL = "http://localhost:8000"

def test_api():
    print("Waiting for server to start...")
    for _ in range(10):
        try:
            r = requests.get(f"{BASE_URL}/health")
            if r.status_code == 200:
                print("Server is up!")
                break
        except requests.exceptions.ConnectionError:
            time.sleep(1)
    else:
        print("Server failed to start.")
        return

    # 1. Create a dummy file
    filename = "test_data.txt"
    content = b"Hello GigaFile!" * 1000
    with open(filename, "wb") as f:
        f.write(content)

    try:
        # 2. Upload file
        print("Uploading file...")
        with open(filename, "rb") as f:
            files = {"file": (filename, f)}
            r = requests.post(f"{BASE_URL}/upload", files=files)
            if r.status_code != 200:
                print(f"Upload failed: {r.text}")
                return
            data = r.json()
            file_id = data["file_id"]
            download_url = f"{BASE_URL}/download/{file_id}"
            delete_key = data["delete_key"]
            print(f"Uploaded! File ID: {file_id}")

        # 3. Download file
        print("Downloading file...")
        r = requests.get(download_url)
        if r.status_code != 200:
            print(f"Download failed: {r.text}")
            return
        
        if r.content == content:
            print("Download verification successful! Content matches.")
        else:
            print("Download verification FAILED! Content mismatch.")

        # 4. Test Zip
        print("Testing Zip...")
        r = requests.post(f"{BASE_URL}/zip", data={"file_ids": file_id, "zip_name": "test_archive"})
        if r.status_code != 200:
             print(f"Zip failed: {r.text}")
        else:
             print(f"Zip successful: {r.json()}")

        # 5. Test Delete
        print("Deleting file...")
        r = requests.delete(f"{BASE_URL}/files/{file_id}", data={"delete_key": delete_key})
        if r.status_code != 200:
            print(f"Delete failed: {r.text}")
        else:
            print("Delete successful.")

    finally:
        if os.path.exists(filename):
            os.remove(filename)

if __name__ == "__main__":
    test_api()
