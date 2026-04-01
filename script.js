// View Elements
const listView = document.getElementById('list-view');
const editorView = document.getElementById('editor-view');

// List Controls
const newNoteBtn = document.getElementById('new-note-btn');
const notesList = document.getElementById('notes-list');
const emptyState = document.getElementById('empty-state');

// Editor Controls
const backBtn = document.getElementById('back-btn');
const deleteNoteBtn = document.getElementById('delete-note-btn');
const mergeFilesBtn = document.getElementById('merge-files-btn');
const noteTitleInput = document.getElementById('note-title-input');
const noteDatetime = document.getElementById('note-datetime');

// Recording Controls
const startBtn = document.getElementById('start-btn');
const stopBtn = document.getElementById('stop-btn');
const copyBtn = document.getElementById('copy-btn');
const downloadBtn = document.getElementById('download-btn');
const shareBtn = document.getElementById('share-btn');
const darkModeBtn = document.getElementById('dark-mode-btn');

const darkOverlay = document.getElementById('dark-overlay');
const exitDarkBtn = document.getElementById('exit-dark-btn');
const darkStatusText = document.getElementById('dark-status-text');
const transcriptionText = document.getElementById('transcription-text');
const statusText = document.getElementById('status-text');
const folderFilesList = document.getElementById('folder-files-list');
const currentRecordingWrapper = document.getElementById('current-recording-wrapper');
const wavyLineContainer = document.getElementById('wavy-line-container');
const darkWavyLineContainer = document.getElementById('dark-wavy-line-container');
const geminiApiKeyInput = document.getElementById('gemini-api-key');
const saveApiKeyBtn = document.getElementById('save-api-key-btn');

const volumeMeterContainer = document.getElementById('volume-meter-container');
const volumeMeterBar = document.getElementById('volume-meter-bar');
const darkVolumeMeterContainer = document.getElementById('dark-volume-meter-container');
const darkVolumeMeterBar = document.getElementById('dark-volume-meter-bar');
const offlineBadge = document.getElementById('offline-badge');

// App State
let notes = [];
let currentNoteId = null;
let isRecording = false;
let wakeLock = null;
let recognition = null;
let recordingStartTime = 0;
let activeStream = null;
let autoChunkTimer = null;
const CHUNK_DURATION_MS = 3600000; // 1 hour
let geminiApiKey = localStorage.getItem('gemini_api_key') || '';

// Audio Analytics State
let audioContext = null;
let analyser = null;
let microphoneSource = null;
let animationId = null;

// Online/Offline Detection
function updateOnlineStatus() {
    const isOnline = navigator.onLine;
    if (isOnline) {
        offlineBadge.classList.add('hidden');
        document.querySelectorAll('.ai-fix-file').forEach(btn => btn.disabled = false);
    } else {
        offlineBadge.classList.remove('hidden');
        document.querySelectorAll('.ai-fix-file').forEach(btn => btn.disabled = true);
    }
}

window.addEventListener('online', updateOnlineStatus);
window.addEventListener('offline', updateOnlineStatus);

// Initialization
document.addEventListener('DOMContentLoaded', () => {
    loadNotes();
    renderNotes();
    updateOnlineStatus(); // 初回の状態確認
    if (geminiApiKey) geminiApiKeyInput.value = geminiApiKey;

    saveApiKeyBtn.addEventListener('click', () => {
        const key = geminiApiKeyInput.value.trim();
        if (key) {
            geminiApiKey = key;
            localStorage.setItem('gemini_api_key', key);
            alert('APIキーを保存しました。');
        } else {
            alert('APIキーを入力してください。');
        }
    });
});

// App Logic: Storage & Notes
function loadNotes() {
    const saved = localStorage.getItem('voiceNotes');
    if (saved) {
        let loadedNotes = JSON.parse(saved);
        
        // --- Data Recovery/Migration Logic ---
        // 過去の「単一テキスト」形式（note.textがある場合）を「フォルダ形式」に自動変換
        loadedNotes = loadedNotes.map(note => {
            if (note.text !== undefined) {
                const legacyText = note.text.trim();
                const migratedFile = {
                    id: Date.now() + Math.random(),
                    text: legacyText || '(空のデータ)',
                    createdAt: note.createdAt || Date.now()
                };
                note.files = [migratedFile];
                delete note.text; // 変換後は古いプロパティを削除
            }
            if (!note.files) note.files = [];
            return note;
        });
        
        notes = loadedNotes;
        notes.sort((a, b) => b.updatedAt - a.updatedAt);
        saveNotes(); // 変換結果を保存
    }
}

function saveNotes() {
    localStorage.setItem('voiceNotes', JSON.stringify(notes));
}

function renderNotes() {
    notesList.innerHTML = '';
    if (notes.length === 0) {
        emptyState.classList.remove('hidden');
    } else {
        emptyState.classList.add('hidden');
        notes.forEach(note => {
            const card = document.createElement('div');
            card.classList.add('note-card');
            const dateStr = new Date(note.createdAt).toLocaleString('ja-JP', { 
                year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute:'2-digit'
            });

            const previewText = (note.files && note.files.length > 0) 
                ? note.files[note.files.length - 1].text 
                : 'テキストなし';

            card.innerHTML = `
                <h3>${note.title || '無題のテキスト'}</h3>
                <div class="preview">${previewText}</div>
                <div class="date">${dateStr}</div>
            `;
            card.addEventListener('click', () => openNote(note.id));
            notesList.appendChild(card);
        });
    }
}

function createNote() {
    const now = Date.now();
    const newNote = {
        id: now.toString(),
        title: '新規フォルダ',
        files: [],
        draft: '',
        createdAt: now,
        updatedAt: now,
        autoGeneratedTitle: true
    };
    notes.unshift(newNote);
    saveNotes();
    openNote(newNote.id);
}

function openNote(id) {
    currentNoteId = String(id);
    const note = notes.find(n => String(n.id) === currentNoteId);
    if (!note) return;

    noteTitleInput.value = note.title;
    transcriptionText.value = note.draft || '';
    if (note.draft) currentRecordingWrapper.classList.remove('hidden');
    else currentRecordingWrapper.classList.add('hidden');
    renderFolderFiles();
    
    const dateStr = new Date(note.createdAt).toLocaleString('ja-JP', { 
        year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute:'2-digit'
    });
    noteDatetime.textContent = `作成日時: ${dateStr}`;

    listView.classList.remove('active');
    listView.classList.add('hidden');
    editorView.classList.remove('hidden');
    editorView.classList.add('active');
}

function closeNote() {
    if (isRecording) stopRecording();
    saveCurrentNote();
    currentNoteId = null;
    renderNotes();
    editorView.classList.remove('active');
    editorView.classList.add('hidden');
    listView.classList.remove('hidden');
    listView.classList.add('active');
}

function renderFolderFiles() {
    folderFilesList.innerHTML = '';
    const note = notes.find(n => String(n.id) === String(currentNoteId));
    if (!note || !note.files || note.files.length === 0) return;
    
    note.files.forEach((file, index) => {
        const fileRow = document.createElement('div');
        fileRow.classList.add('file-row');
        
        const dateStr = new Date(file.createdAt).toLocaleString('ja-JP', { 
            year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute:'2-digit', second:'2-digit'
        });

        // 修正版テキストがあるか確認
        const correctedHtml = file.correctedText ? `
            <div class="corrected-container">
                <div class="corrected-label">✨ AI修正内容</div>
                <div class="corrected-content">${file.correctedText}</div>
            </div>
        ` : '';
        
        const isOnline = navigator.onLine;
        fileRow.innerHTML = `
            <div class="file-header-row">
                <span class="file-date">ファイル ${index + 1} (${dateStr})</span>
                <div class="file-actions">
                    <button class="btn outline sm ai-fix-file" data-id="${file.id}" ${isOnline ? '' : 'disabled'}>AI修正</button>
                    <button class="btn outline sm copy-file" data-id="${file.id}">文字コピー</button>
                    <button class="btn outline sm danger delete-file" data-id="${file.id}">削除</button>
                </div>
            </div>
            <div class="file-content">${file.text}</div>
            ${correctedHtml}
        `;
        folderFilesList.appendChild(fileRow);
    });

    bindFileActions(note);
}

function bindFileActions(note) {
    document.querySelectorAll('.ai-fix-file').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const id = e.currentTarget.dataset.id;
            const file = note.files.find(f => String(f.id) === String(id));
            if (file) {
                await fixTextWithGemini(note.id, file.id, e.currentTarget);
            }
        });
    });

    document.querySelectorAll('.copy-file').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const id = e.currentTarget.dataset.id;
            const file = note.files.find(f => String(f.id) === String(id));
            if (file) {
                const textToCopy = file.correctedText ? `${file.text}\n\n【AI修正版】\n${file.correctedText}` : file.text;
                await navigator.clipboard.writeText(textToCopy);
                const orig = e.currentTarget.textContent;
                e.currentTarget.textContent = '完了';
                setTimeout(() => e.currentTarget.textContent = orig, 2000);
            }
        });
    });

    document.querySelectorAll('.delete-file').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            if (confirm("このファイルを削除しますか？")) {
                const id = e.currentTarget.dataset.id;
                const fileIndex = note.files.findIndex(f => String(f.id) === String(id));
                if (fileIndex > -1) {
                    note.files.splice(fileIndex, 1);
                    saveCurrentNote();
                    renderFolderFiles();
                }
            }
        });
    });
}

async function fixTextWithGemini(noteId, fileId, btnElement) {
    if (!geminiApiKey) {
        alert("Gemini APIキーを設定してください。");
        return;
    }

    const note = notes.find(n => String(n.id) === String(noteId));
    if (!note) return;
    const file = note.files.find(f => String(f.id) === String(fileId));
    if (!file) return;

    btnElement.classList.add('loading');
    btnElement.disabled = true;

    try {
        const prompt = `以下の文字起こしテキストの誤字脱字を修正し、読みやすく整形してください。意味は絶対に変えないでください。出力は修正後のテキストのみにしてください。\n\nテキスト：\n${file.text}`;
        
        // 最新の Gemini 3 Flash モデル (gemini-3-flash-preview) を使用
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${geminiApiKey}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }]
            })
        });

        if (!response.ok) {
            const errorData = await response.json();
            const msg = errorData.error?.message || "";
            if (msg.includes("API key not valid")) {
                throw new Error("APIキーが正しくありません。取得したキーを正確に入力してください。");
            } else {
                throw new Error(msg || `通信エラーが発生しました (Status: ${response.status})`);
            }
        }

        const data = await response.json();
        
        // 回答が正しく生成されたかチェック
        if (data.candidates && data.candidates[0].content && data.candidates[0].content.parts) {
            file.correctedText = data.candidates[0].content.parts[0].text.trim();
            saveNotes();
            renderFolderFiles();
        } else if (data.promptFeedback && data.promptFeedback.blockReason) {
            throw new Error(`AIの安全ポリシーにより回答がブロックされました。理由: ${data.promptFeedback.blockReason}`);
        } else if (data.candidates && data.candidates[0].finishReason === "SAFETY") {
            throw new Error("安全性の懸念があるため、AIが回答を生成できませんでした。");
        } else {
            console.error("Gemini Response Structure:", data);
            throw new Error("AIからの応答が空、または解析できない形式です。");
        }
    } catch (error) {
        console.error("Gemini API Error details:", error);
        alert("AI修正中にエラーが発生しました：\n" + error.message);
    } finally {
        btnElement.classList.remove('loading');
        btnElement.disabled = false;
    }
}

function saveCurrentNote() {
    if (!currentNoteId) return;
    const note = notes.find(n => String(n.id) === String(currentNoteId));
    if (note) {
        const allFilesText = note.files.map(f => f.text.trim()).filter(t => t).join(' ');
        if (note.autoGeneratedTitle && allFilesText) {
            let cleanText = allFilesText.replace(/\n/g, ' ').trim();
            let newTitle = cleanText.substring(0, 30);
            if (cleanText.length > 30) newTitle += '...';
            note.title = newTitle || '無題のフォルダ';
            noteTitleInput.value = note.title;
        }
        note.updatedAt = Date.now();
        saveNotes();
    }
}

function saveCurrentDraft() {
    if (!currentNoteId) return;
    const note = notes.find(n => String(n.id) === String(currentNoteId));
    if (note) {
        note.draft = transcriptionText.value;
        saveNotes();
    }
}

async function deleteCurrentNote() {
    if (!currentNoteId) return;
    if (confirm("本当にこのフォルダを削除しますか？")) {
        notes = notes.filter(n => String(n.id) !== String(currentNoteId));
        saveNotes();
        closeNote();
    }
}

// Visualizer (Wavy Line Control)
function showWavyLine() {
    if (wavyLineContainer) wavyLineContainer.classList.remove('hidden');
    if (darkWavyLineContainer) darkWavyLineContainer.classList.remove('hidden');
}

function hideWavyLine() {
    if (wavyLineContainer) wavyLineContainer.classList.add('hidden');
    if (darkWavyLineContainer) darkWavyLineContainer.classList.add('hidden');
}

// 音量メーターの制御ロジック
async function initAudioAnalysis(stream) {
    try {
        if (!audioContext) {
            audioContext = new (window.AudioContext || window.webkitAudioContext)();
        }
        
        if (audioContext.state === 'suspended') {
            await audioContext.resume();
        }

        analyser = audioContext.createAnalyser();
        analyser.fftSize = 256;
        microphoneSource = audioContext.createMediaStreamSource(stream);
        microphoneSource.connect(analyser);

        if (volumeMeterContainer) volumeMeterContainer.classList.remove('hidden');
        if (darkVolumeMeterContainer) darkVolumeMeterContainer.classList.remove('hidden');
        
        updateVolumeMeter();
    } catch (e) {
        console.error("Audio Context Error:", e);
    }
}

function updateVolumeMeter() {
    if (!isRecording || !analyser) return;

    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(dataArray);

    // 平均音量を計算
    let sum = 0;
    for (let i = 0; i < dataArray.length; i++) {
        sum += dataArray[i];
    }
    const average = sum / dataArray.length;
    const volumePercent = Math.min(100, (average / 128) * 100);

    // UI更新
    if (volumeMeterBar) volumeMeterBar.style.width = volumePercent + "%";
    if (darkVolumeMeterBar) darkVolumeMeterBar.style.width = volumePercent + "%";

    animationId = requestAnimationFrame(updateVolumeMeter);
}

function stopAudioAnalysis() {
    if (animationId) cancelAnimationFrame(animationId);
    if (volumeMeterContainer) volumeMeterContainer.classList.add('hidden');
    if (darkVolumeMeterContainer) darkVolumeMeterContainer.classList.add('hidden');
    if (volumeMeterBar) volumeMeterBar.style.width = "0%";
    if (darkVolumeMeterBar) darkVolumeMeterBar.style.width = "0%";
    
    // ソースの切断
    if (microphoneSource) {
        microphoneSource.disconnect();
        microphoneSource = null;
    }
}

// Recognition Logic
function initSpeechRecognition() {
    window.SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!window.SpeechRecognition) {
        statusText.textContent = "音声認識に対応していません。";
        return;
    }
    
    recognition = new SpeechRecognition();
    recognition.lang = 'ja-JP';
    recognition.interimResults = true; 
    recognition.continuous = true; 
    recognition.maxAlternatives = 1;

    let lastFinalIndex = -1;
    recognition.onstart = () => { 
        lastFinalIndex = -1; 
        statusText.textContent = "マイク準備完了：お話しください";
    };
    
    recognition.onresult = (event) => {
        let finalText = '';
        let interimText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
                if (i > lastFinalIndex) { finalText += transcript; lastFinalIndex = i; }
            } else { interimText += transcript; }
        }
        
        if (finalText) {
            transcriptionText.value += finalText + '\n';
            transcriptionText.scrollTop = transcriptionText.scrollHeight;
            saveCurrentDraft();
        }
        
        if (interimText) {
            statusText.textContent = "認識中: " + interimText.substring(0, 30);
        } else {
            statusText.textContent = "録音中...";
        }
    };
    
    recognition.onerror = (event) => { 
        const errorMessages = {
            'no-speech': '声が検出されませんでした。マイクの向きを確認してください。',
            'audio-capture': 'マイクが見つかりません。',
            'network': '通信エラー：インターネット接続を確認してください。',
            'not-allowed': 'マイク許可がありません（ブラウザ設定）。',
            'service-not-allowed': 'Google音声認識サービスに接続できません。',
            'bad-grammar': '文法エラーが発生しました。',
            'language-not-supported': '指定された言語に対応していません。'
        };
        const msg = errorMessages[event.error] || "エラー: " + event.error;
        statusText.textContent = "⚠️ " + msg;
        console.error("Speech Recognition Error:", event.error);
    };
    
    recognition.onend = () => {
        if (isRecording) {
            setTimeout(() => { 
                if (isRecording) { 
                    try { 
                        recognition.start(); 
                        statusText.textContent = "録音中 (自動再開)"; 
                    } catch(e) {}
                } 
            }, 300);
        }
    };
}

async function startRecording() {
    if (recognition) { try { recognition.onend = null; recognition.abort(); } catch(e) {} }
    initSpeechRecognition();
    if (!recognition) return;

    const setupStream = async (stream) => {
        activeStream = stream;
        isRecording = true;
        recordingStartTime = Date.now();
        currentRecordingWrapper.classList.remove('hidden');
        transcriptionText.disabled = false;
        
        // 音量解析の初期化
        initAudioAnalysis(stream);
        
        if ("vibrate" in navigator) navigator.vibrate(50);
        updateUIState();
        recognition.start();
        
        setTimeout(() => {
            if (isRecording) showWavyLine();
        }, 1500);

        autoChunkTimer = setTimeout(() => {
            if (isRecording) { stopRecording(true); setTimeout(startRecording, 500); }
        }, CHUNK_DURATION_MS);

        if ('wakeLock' in navigator) {
            try {
                wakeLock = await navigator.wakeLock.request('screen');
                wakeLock.addEventListener('release', () => {
                    if (isRecording) navigator.wakeLock.request('screen').then(lock => wakeLock = lock);
                });
            } catch(e) {}
        }
    };

    if (activeStream && activeStream.active) {
        setupStream(activeStream);
    } else {
        navigator.mediaDevices.getUserMedia({ audio: true }).then(setupStream).catch(err => {
            console.error(err);
            statusText.textContent = "マイク使用不可";
        });
    }
}

function stopRecording(isAutoRestart = false) {
    if (!isRecording) return;
    isRecording = false;
    if (autoChunkTimer) clearTimeout(autoChunkTimer);
    if (recognition) { try { recognition.onend = null; recognition.stop(); } catch(e) {} }
    if (wakeLock) { wakeLock.release().then(() => wakeLock = null).catch(e => {}); }

    // 音量解析の停止
    stopAudioAnalysis();

    const textVal = transcriptionText.value.trim();
    const activeNoteId = currentNoteId;

    const note = notes.find(n => String(n.id) === String(activeNoteId));
    if (note) {
        note.files.push({
            id: Date.now() + Math.random(),
            text: textVal || '(文字なし)',
            createdAt: Date.now()
        });
        note.draft = ''; // 保存時に下書きをクリア
        saveCurrentNote(); renderFolderFiles();
    }
    
    if (!isAutoRestart && activeStream) {
        activeStream.getTracks().forEach(t => t.stop());
        activeStream = null;
    }
    
    transcriptionText.value = '';
    currentRecordingWrapper.classList.add('hidden');
    hideWavyLine();
    updateUIState();
}

function updateUIState() {
    startBtn.disabled = isRecording;
    stopBtn.disabled = !isRecording;
}

// Global Event Listeners
newNoteBtn.addEventListener('click', createNote);
backBtn.addEventListener('click', closeNote);
deleteNoteBtn.addEventListener('click', deleteCurrentNote);
startBtn.addEventListener('click', startRecording);
stopBtn.addEventListener('click', () => stopRecording(false));
mergeFilesBtn.addEventListener('click', () => {
    const note = notes.find(n => String(n.id) === String(currentNoteId));
    if (!note || note.files.length <= 1) return;
    if (confirm("全てのテキストを1つに繋げますか？")) {
        note.files = [{ id: Date.now(), text: note.files.map(f => f.text).join('\n\n'), createdAt: note.files[0].createdAt }];
        saveCurrentNote(); renderFolderFiles();
    }
});
noteTitleInput.addEventListener('input', () => {
    const note = notes.find(n => String(n.id) === String(currentNoteId));
    if (note) note.autoGeneratedTitle = false;
    saveCurrentNote();
});
transcriptionText.addEventListener('input', saveCurrentDraft);
darkModeBtn.addEventListener('click', () => darkOverlay.classList.remove('hidden'));
exitDarkBtn.addEventListener('click', () => darkOverlay.classList.add('hidden'));
shareBtn.addEventListener('click', () => {
    const note = notes.find(n => String(n.id) === String(currentNoteId));
    if (note) navigator.share({ title: note.title, text: note.files.map(f => f.text).join('\n\n') });
});
copyBtn.addEventListener('click', () => {
    const note = notes.find(n => String(n.id) === String(currentNoteId));
    if (note) navigator.clipboard.writeText(note.files.map(f => f.text).join('\n\n')).then(() => alert('全コピー完了'));
});
downloadBtn.addEventListener('click', () => {
    const note = notes.find(n => String(n.id) === String(currentNoteId));
    if (note) {
        const blob = new Blob([note.files.map(f => f.text).join('\n\n')], { type: 'text/plain' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${note.title}.txt`; a.click();
    }
});
