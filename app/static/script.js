document.addEventListener('DOMContentLoaded', () => {
    // Dropzone Logic
    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('fileInput');
    const fileList = document.getElementById('fileList');
    const zipBtn = document.getElementById('zipBtn');

    // History
    const historySection = document.getElementById('historySection');
    const historyList = document.getElementById('historyList');

    let uploadedFiles = []; // For current session zip/email
    loadHistory();

    dropzone.addEventListener('click', () => fileInput.click());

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
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <span class="file-name"><i class="fas fa-file"></i> ${file.name}</span>
                    <span class="status-text" style="font-size:0.8em; color:var(--text-muted);">0%</span>
                </div>
                <div class="progress-bar"><div class="progress-fill" style="width: 0%"></div></div>
                <div class="link-box hidden"></div>
            </div>
        `;
        fileList.prepend(item); // Add to top

        const progressFill = item.querySelector('.progress-fill');
        const statusText = item.querySelector('.status-text');
        const linkBox = item.querySelector('.link-box');

        // Form Data
        const formData = new FormData();
        formData.append('file', file);
        formData.append('retention_days', document.getElementById('retentionSelect').value);
        const pwd = document.getElementById('globalPassword').value;
        const email = document.getElementById('emailInput').value;

        if (pwd) formData.append('password', pwd);
        if (email) formData.append('email', email); // Server handles background sending

        // Upload Request
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/upload', true);

        xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) {
                const percent = Math.round((e.loaded / e.total) * 100);
                progressFill.style.width = percent + '%';
                statusText.textContent = percent + '%';
            }
        };

        xhr.onload = () => {
            if (xhr.status === 200) {
                const data = JSON.parse(xhr.responseText);
                statusText.textContent = 'Completed';
                statusText.style.color = 'var(--success)';

                // Store metadata for Zip / Email
                const meta = {
                    url: data.download_url,
                    name: file.name,
                    dlkey: data.delete_key,
                    delkey: data.delete_key,
                    expiry: data.expiry_date,
                    timestamp: new Date().getTime(),
                    memo: ""
                };
                uploadedFiles.push(meta);
                saveToHistory(meta); // Save persistence

                // Show zip button if we have files
                zipBtn.style.display = 'block';

                // IDs for elements
                const linkId = 'link-' + Math.random().toString(36).substr(2, 9);
                const qrId = 'qr-' + Math.random().toString(36).substr(2, 9);
                const memoId = 'memo-' + Math.random().toString(36).substr(2, 9);

                // Render Result UI
                linkBox.innerHTML = `
                    <div style="margin-bottom: 8px; word-break: break-all;">
                        <strong style="color:var(--primary);">Download:</strong> 
                        <a href="${data.download_url}" target="_blank" id="${linkId}">${data.download_url}</a>
                        <button class="btn-small" onclick="copyText('${data.download_url}')"><i class="fas fa-copy"></i></button>
                    </div>
                    
                    <div style="font-size: 0.85em; color: var(--text-muted); display: flex; gap: 10px; flex-wrap: wrap;">
                         <span>DEL: <code style="background:rgba(255,255,255,0.1); padding:2px 4px; border-radius:4px;">${data.delete_key}</code></span>
                         <span>EXP: ${data.expiry_date || 'N/A'}</span>
                    </div>

                    <div style="margin-top: 12px; display: flex; gap: 8px;">
                        <button class="btn-small" onclick="toggleQR('${data.download_url}', '${qrId}')"><i class="fas fa-qrcode"></i> QR</button>
                        <button class="btn-small" onclick="shortenUrl('${data.download_url}', '${linkId}')"><i class="fas fa-compress-arrows-alt"></i> Shorten</button>
                    </div>
                    <div id="${qrId}" class="qr-container hidden" style="margin-top: 10px;"></div>
                    
                    <input type="text" id="${memoId}" class="memo-input" placeholder="Add a memo..." oninput="updateMemo('${data.download_url}', this.value)">
                `;
                linkBox.classList.remove('hidden');

            } else {
                statusText.textContent = 'Failed';
                statusText.style.color = 'var(--danger)';
            }
        };

        xhr.onerror = () => {
            statusText.textContent = 'Error';
            statusText.style.color = 'var(--danger)';
        };

        xhr.send(formData);
    }

    // Zip Logic (unchanged from previous)
    zipBtn.addEventListener('click', () => {
        if (uploadedFiles.length === 0) return;
        const originalText = zipBtn.innerHTML;
        zipBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Merging...';
        zipBtn.disabled = true;

        const urls = uploadedFiles.map(f => f.url);
        const zipName = "GigaFile_Merged_" + new Date().getTime();
        const pwd = document.getElementById('globalPassword').value;

        const formData = new FormData();
        formData.append('file_urls', urls.join(','));
        formData.append('zip_name', zipName);
        if (pwd) formData.append('password', pwd);

        fetch('/zip', { method: 'POST', body: formData })
            .then(res => res.json())
            .then(data => {
                zipBtn.innerHTML = originalText;
                zipBtn.disabled = false;
                if (data.status === 'success') {
                    // Add to list and history
                    const meta = {
                        url: data.download_url,
                        name: data.file_name + " (Merged)",
                        dlkey: "",
                        delkey: data.delete_key,
                        expiry: "N/A",
                        timestamp: new Date().getTime(),
                        memo: "Merged Archive"
                    };
                    saveToHistory(meta);

                    // For simplicity, just reload history to show it
                    loadHistory();
                    alert("Zip created and added to history!");
                } else {
                    alert("Zip failed: " + JSON.stringify(data));
                }
            })
            .catch(e => {
                zipBtn.innerHTML = originalText;
                zipBtn.disabled = false;
                alert("Zip error");
            });
    });

    // History Functions
    function saveToHistory(meta) {
        let history = JSON.parse(localStorage.getItem('giga_history') || '[]');
        // Dedupe
        history = history.filter(h => h.url !== meta.url);
        history.unshift(meta); // Add to top
        localStorage.setItem('giga_history', JSON.stringify(history));
        loadHistory();
    }

    window.updateMemo = function (url, text) {
        let history = JSON.parse(localStorage.getItem('giga_history') || '[]');
        const idx = history.findIndex(h => h.url === url);
        if (idx !== -1) {
            history[idx].memo = text;
            localStorage.setItem('giga_history', JSON.stringify(history));

            // Sync with history list if we are typing in Main list
            // Or sync with Main list if typing in history list?
            // Actually, simply re-rendering history might lose focus if we are typing IN history list.
            // So we just update storage. The UI is independent.
        }
    };

    window.clearHistory = function () {
        if (confirm("Clear all upload history?")) {
            localStorage.removeItem('giga_history');
            loadHistory();
        }
    };

    function loadHistory() {
        const history = JSON.parse(localStorage.getItem('giga_history') || '[]');
        if (history.length === 0) {
            historySection.style.display = 'none';
            historyList.innerHTML = '';
            return;
        }

        historySection.style.display = 'block';
        historyList.innerHTML = '';

        history.forEach(item => {
            const el = document.createElement('div');
            el.className = 'file-item';

            // Re-create the UI for a history item (similar to upload success)
            const linkId = 'hist-link-' + Math.random().toString(36).substr(2, 9);
            const qrId = 'hist-qr-' + Math.random().toString(36).substr(2, 9);

            // Check if user has memo
            const memoValue = item.memo || "";

            el.innerHTML = `
                 <div class="file-info">
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <span class="file-name"><i class="fas fa-history"></i> ${item.name}</span>
                        <span style="font-size:0.75em; color:var(--text-muted);">${new Date(item.timestamp).toLocaleDateString()}</span>
                    </div>
                    <div class="link-box">
                        <div style="margin-bottom: 8px; word-break: break-all;">
                            <strong style="color:var(--primary);">URL:</strong> 
                            <a href="${item.url}" target="_blank" id="${linkId}">${item.url}</a>
                            <button class="btn-small" onclick="copyText('${item.url}')"><i class="fas fa-copy"></i></button>
                        </div>
                        <div style="font-size: 0.85em; color: var(--text-muted); display:flex; gap:10px;">
                             <span>DEL: <code>${item.delkey}</code></span>
                             <span>EXP: ${item.expiry || '?'}</span>
                        </div>
                        <div style="margin-top: 12px; display: flex; gap: 8px;">
                            <button class="btn-small" onclick="toggleQR('${item.url}', '${qrId}')"><i class="fas fa-qrcode"></i> QR</button>
                            <button class="btn-small" onclick="shortenUrl('${item.url}', '${linkId}')"><i class="fas fa-compress-arrows-alt"></i> Shorten</button>
                        </div>
                        <div id="${qrId}" class="qr-container hidden" style="margin-top: 10px;"></div>
                        
                        <input type="text" class="memo-input" placeholder="Add a memo..." value="${memoValue}" oninput="updateMemo('${item.url}', this.value)">
                    </div>
                </div>
            `;
            historyList.appendChild(el);
        });
    }

});

// Global Helpers (Same as before)
window.copyText = function (text) {
    if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(() => {
            // Toast?
            const btn = document.createElement('div');
            btn.style.position = 'fixed';
            btn.style.bottom = '20px';
            btn.style.right = '20px';
            btn.style.background = 'var(--success)';
            btn.style.color = 'white';
            btn.style.padding = '8px 16px';
            btn.style.borderRadius = '8px';
            btn.style.zIndex = '9999';
            btn.textContent = 'Copied!';
            document.body.appendChild(btn);
            setTimeout(() => btn.remove(), 2000);
        });
    } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        alert("Copied!");
    }
};

window.toggleQR = function (url, containerId) {
    const container = document.getElementById(containerId);
    if (!container.classList.contains('hidden')) {
        container.classList.add('hidden');
        return;
    }

    container.innerHTML = "";
    new QRCode(container, {
        text: url,
        width: 128,
        height: 128,
        colorDark: "#000000",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.H
    });
    container.classList.remove('hidden');
};

window.shortenUrl = function (longUrl, linkId) {
    const apiUrl = `https://tinyurl.com/api-create.php?url=${encodeURIComponent(longUrl)}`;
    fetch(apiUrl)
        .then(r => r.text())
        .then(short => {
            const el = document.getElementById(linkId);
            if (el) {
                el.href = short;
                el.textContent = short;
            }
        })
        .catch(e => alert("Shorten failed"));
};
