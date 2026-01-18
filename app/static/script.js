document.addEventListener('DOMContentLoaded', () => {
    // Tabs
    const tabs = document.querySelectorAll('.tab');
    const contents = document.querySelectorAll('.content');

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(t => t.classList.remove('active'));
            contents.forEach(c => c.classList.add('hidden'));

            tab.classList.add('active');
            document.getElementById(`tab-${tab.dataset.tab}`).classList.remove('hidden');
        });
    });

    // File Upload
    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('fileInput');
    const fileList = document.getElementById('fileList');
    const zipBtn = document.getElementById('zipBtn');

    let uploadedFileIds = [];

    dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('dragover');
    });

    dropzone.addEventListener('dragleave', () => {
        dropzone.classList.remove('dragover');
    });

    dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('dragover');
        handleFiles(e.dataTransfer.files);
    });

    fileInput.addEventListener('change', (e) => {
        handleFiles(e.target.files);
    });

    function handleFiles(files) {
        Array.from(files).forEach(uploadFile);
    }

    function uploadFile(file) {
        // UI Item
        const item = document.createElement('div');
        item.className = 'file-item';
        item.innerHTML = `
            <div class="file-info">
                <span class="file-name">${file.name}</span>
                <div class="progress-bar"><div class="progress-fill" style="width: 0%"></div></div>
                <div class="link-box hidden"></div>
            </div>
            <div class="file-actions">
                <button class="btn-delete" style="color: red; background: none; border: none; cursor: pointer; display: none;">×</button>
            </div>
        `;
        fileList.appendChild(item);

        const progressFill = item.querySelector('.progress-fill');
        const linkBox = item.querySelector('.link-box');

        // Form Data
        const formData = new FormData();
        formData.append('file', file);

        // Get Settings
        const retention = document.getElementById('retentionSelect').value;
        const password = document.getElementById('globalPassword').value;
        const email = document.getElementById('emailInput').value;

        formData.append('retention_days', retention);
        if (password) formData.append('password', password);
        if (email) formData.append('email', email);

        // Upload Request
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/upload', true);

        xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) {
                const percent = (e.loaded / e.total) * 100;
                progressFill.style.width = percent + '%';
            }
        };

        xhr.onload = () => {
            if (xhr.status === 200) {
                const data = JSON.parse(xhr.responseText);

                // Show link and delete key
                const fullUrl = data.download_url;
                linkBox.innerHTML = `
                    <strong>Download:</strong> <a href="${fullUrl}" target="_blank">${fullUrl}</a><br>
                    <small>Delete Key: ${data.delete_key}</small>
                `;
                linkBox.classList.remove('hidden');

                // Zip functionality is disabled in Proxy mode for now
                // zipBtn.style.display = 'block'; 
            } else {
                linkBox.textContent = "Upload failed";
                linkBox.classList.remove('hidden');
                linkBox.style.color = "red";
            }
        };

        xhr.onerror = () => {
            linkBox.textContent = "Network error";
            linkBox.classList.remove('hidden');
            linkBox.style.color = "red";
        };

        xhr.send(formData);
    }

    // Zip Logic
    zipBtn.addEventListener('click', () => {
        if (uploadedFileIds.length === 0) return;

        const password = document.getElementById('globalPassword').value;
        const zipName = "GigaFile_Archive_" + new Date().toISOString().slice(0, 10);

        const formData = new FormData();
        formData.append('file_ids', uploadedFileIds.join(','));
        formData.append('zip_name', zipName);
        if (password) formData.append('password', password);

        fetch('/zip', {
            method: 'POST',
            body: formData
        })
            .then(res => res.json())
            .then(data => {
                if (data.status === 'success') {
                    // Show zip link
                    const zipItem = document.createElement('div');
                    zipItem.className = 'file-item';
                    zipItem.style.background = '#e6fffa';
                    zipItem.style.borderColor = '#38b2ac';

                    const fullUrl = window.location.origin + data.download_url;

                    zipItem.innerHTML = `
                    <div class="file-info">
                        <span class="file-name" style="color: #2c7a7b; font-weight: bold;">📦 ${zipName}.zip (Merged)</span>
                        <div class="link-box">${fullUrl}</div>
                    </div>
                `;
                    fileList.prepend(zipItem);
                } else {
                    alert('Zip creation failed');
                }
            })
            .catch(err => {
                console.error(err);
                alert('Error creating zip');
            });
    });
});
