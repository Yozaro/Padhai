const API_URL = '/api';
let currentChannelId = null;

if (!localStorage.getItem('token')) window.location.href = '/index.html';

function logout() {
    localStorage.removeItem('token');
    window.location.href = '/index.html';
}

async function fetchWithAuth(url, options = {}) {
    const token = localStorage.getItem('token');
    const headers = { ...options.headers, 'Authorization': token, 'Content-Type': 'application/json' };
    const res = await fetch(url, { ...options, headers });
    if (res.status === 401) logout();
    return res;
}

async function loadChannels() {
    try {
        const res = await fetchWithAuth(`${API_URL}/channels`);
        if (!res.ok) throw new Error(`Server Error: ${res.status}`);
        
        const channels = await res.json();
        const list = document.getElementById('channel-list');
        list.innerHTML = '';

        if (channels.length === 0) {
            list.innerHTML = '<p style="padding:10px; color:#aaa;">No channels found.<br>Run /assign in Discord first.</p>';
            return;
        }

        channels.forEach(ch => {
            const div = document.createElement('div');
            div.className = 'channel-item';
            div.innerText = `${ch.subject || 'Unknown Subject'}`;
            div.onclick = () => selectChannel(ch);
            list.appendChild(div);
        });
    } catch (err) {
        document.getElementById('channel-list').innerHTML = `<p style="color: red; padding: 10px;">Error loading channels:<br>${err.message}</p>`;
    }
}

async function selectChannel(channel) {
    currentChannelId = channel.channel_id;
    document.getElementById('current-subject').innerText = `Editing: ${channel.subject}`;
    document.getElementById('editor-controls').style.display = 'block';
    document.getElementById('current-channel-id').innerText = channel.channel_id;
    
    document.querySelectorAll('.channel-item').forEach(el => el.classList.remove('active'));
    
    document.getElementById('blue-icon').value = channel.blue_icon || '🔵';
    document.getElementById('green-icon').value = channel.green_icon || '🟢';
    document.getElementById('blue-header').value = channel.blue_header || '👤';
    document.getElementById('green-header').value = channel.green_header || '👤';
    document.getElementById('table-style').value = channel.table_style || 'vertical';

    const res = await fetchWithAuth(`${API_URL}/chapters/${channel.channel_id}`);
    const chapters = await res.json();
    renderPreview(chapters);
    document.getElementById('chapter-input').value = '';
}

let currentChaptersCache = [];

function renderPreview(chapters) {
    currentChaptersCache = chapters;
    const preview = document.getElementById('preview-list');
    preview.innerHTML = ''; 

    if (chapters.length === 0) {
        preview.innerText = '(No chapters yet)';
        return;
    }

    chapters.forEach(ch => {
        const row = document.createElement('div');
        row.className = 'chapter-row';
        row.id = `row-${ch.number}`;
        
        const info = document.createElement('span');
        info.className = 'chapter-info';
        info.innerText = `${ch.number}. ${ch.title}`;
        
        const actions = document.createElement('div');
        actions.className = 'edit-actions';
        
        const editBtn = document.createElement('button');
        editBtn.className = 'mini-btn';
        editBtn.innerText = '✏️';
        editBtn.onclick = () => enableInlineEdit(ch.number, ch.title);
        
        actions.appendChild(editBtn);
        row.appendChild(info);
        row.appendChild(actions);
        preview.appendChild(row);
    });
}

function enableInlineEdit(number, currentTitle) {
    const row = document.getElementById(`row-${number}`);
    row.innerHTML = ''; // Clear row

    const spanNum = document.createElement('span');
    spanNum.style.marginRight = '10px';
    spanNum.innerText = `${number}.`;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'inline-input';
    input.id = `input-${number}`;
    input.value = currentTitle;

    const actions = document.createElement('div');
    actions.className = 'edit-actions';

    const saveBtn = document.createElement('button');
    saveBtn.className = 'mini-btn';
    saveBtn.style.backgroundColor = 'var(--success-color)';
    saveBtn.innerText = '💾';
    saveBtn.onclick = () => saveInlineEdit(number);

    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'mini-btn';
    cancelBtn.style.backgroundColor = 'var(--danger-color)';
    cancelBtn.innerText = '❌';
    cancelBtn.onclick = () => cancelInlineEdit(number, currentTitle);

    actions.appendChild(saveBtn);
    actions.appendChild(cancelBtn);

    row.appendChild(spanNum);
    row.appendChild(input);
    row.appendChild(actions);
}

function cancelInlineEdit(number, originalTitle) {
    const row = document.getElementById(`row-${number}`);
    row.innerHTML = '';
    
    const info = document.createElement('span');
    info.className = 'chapter-info';
    info.innerText = `${number}. ${originalTitle}`;
    
    const actions = document.createElement('div');
    actions.className = 'edit-actions';
    
    const editBtn = document.createElement('button');
    editBtn.className = 'mini-btn';
    editBtn.innerText = '✏️';
    editBtn.onclick = () => enableInlineEdit(number, originalTitle);
    
    actions.appendChild(editBtn);
    row.appendChild(info);
    row.appendChild(actions);
}

async function saveInlineEdit(number) {
    const newTitle = document.getElementById(`input-${number}`).value;
    if (!newTitle.trim()) return alert('Name cannot be empty');
    
    await fetchWithAuth(`${API_URL}/chapters/${currentChannelId}/${number}`, {
        method: 'PATCH',
        body: JSON.stringify({ title: newTitle })
    });
    
    alert('✅ Renamed!');
    const res = await fetchWithAuth(`${API_URL}/chapters/${currentChannelId}`);
    renderPreview(await res.json());
}

function copyToEditor() {
    if (currentChaptersCache.length === 0) return alert('Nothing to copy!');
    const listText = currentChaptersCache.map(c => `${c.title}`).join('\n');
    document.getElementById('chapter-input').value = listText;
    alert('📋 Copied all chapters to the text box above for bulk editing.');
}

async function saveSettings() {
    const blue = document.getElementById('blue-icon').value;
    const green = document.getElementById('green-icon').value;
    const blueH = document.getElementById('blue-header').value;
    const greenH = document.getElementById('green-header').value;
    const style = document.getElementById('table-style').value;
    
    await fetchWithAuth(`${API_URL}/channels/${currentChannelId}/icons`, {
        method: 'PATCH',
        body: JSON.stringify({
            blue_icon: blue, 
            green_icon: green,
            blue_header: blueH,
            green_header: greenH,
            table_style: style
        })
    });
    
    alert('✅ Settings updated!');
    loadChannels(); 
}

async function deleteSubject() {
    if (!currentChannelId) return;
    const subjectName = document.getElementById('current-subject').innerText.replace('Editing: ', '');
    
    if (!confirm(`⚠️ DANGER: Are you sure you want to delete the subject "${subjectName}"?\n\nThis will remove it from the dashboard and delete all tracking data.`)) return;

    await fetchWithAuth(`${API_URL}/channels/${currentChannelId}`, {
        method: 'DELETE'
    });

    alert('🗑️ Subject deleted from dashboard.');
    document.getElementById('editor-controls').style.display = 'none';
    document.getElementById('current-subject').innerText = 'Select a Subject';
    currentChannelId = null;
    loadChannels();
}

async function saveChapters() {
    const text = document.getElementById('chapter-input').value;
    if (!text.trim()) return alert('Please enter text');
    if (!confirm('Replace entire list?')) return;

    await fetchWithAuth(`${API_URL}/chapters/${currentChannelId}`, {
        method: 'PUT',
        body: JSON.stringify({ list: text })
    });
    alert('✅ Saved!');
    const ch = { channel_id: currentChannelId, subject: document.getElementById('current-subject').innerText.replace('Editing: ', '') };
    const res = await fetchWithAuth(`${API_URL}/chapters/${currentChannelId}`);
    renderPreview(await res.json());
}

async function appendChapters() {
    const text = document.getElementById('chapter-input').value;
    if (!text.trim()) return alert('Please enter text');

    await fetchWithAuth(`${API_URL}/chapters/${currentChannelId}`, {
        method: 'POST',
        body: JSON.stringify({ list: text })
    });
    alert('✅ Appended!');
    const res = await fetchWithAuth(`${API_URL}/chapters/${currentChannelId}`);
    renderPreview(await res.json());
}

async function clearChapters() {
    if (!confirm('Delete EVERYTHING?')) return;
    await fetchWithAuth(`${API_URL}/chapters/${currentChannelId}`, { method: 'DELETE' });
    alert('🗑️ Cleared!');
    renderPreview([]);
}

loadChannels();
