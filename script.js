import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  getFirestore,
  doc,
  setDoc,
  deleteDoc,
  collection,
  getDocs,
  onSnapshot
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const firebaseConfig = {
  apiKey: "AIzaSyATwaSWo67CHrhDVuX-cQGD6mpRXtgnB8k",
  authDomain: "study-todo-app-605cc.firebaseapp.com",
  projectId: "study-todo-app-605cc",
  storageBucket: "study-todo-app-605cc.firebasestorage.app",
  messagingSenderId: "90454164229",
  appId: "1:90454164229:web:6d015a83b5ef15cf96ed6c"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUser = null;
let unsubscribeSnapshot = null;

// =========================================================
// クリックした場所から音符がほわほわ浮かぶエフェクト
// =========================================================
const NOTE_SYMBOLS = ['♪', '♫', '♩', '♬'];
const NOTE_COLORS = ['#2563eb', '#0284c7', '#059669', '#7c3aed'];

function spawnFloatingNote(x, y) {
  const note = document.createElement('span');
  note.className = 'floating-note';
  note.textContent = NOTE_SYMBOLS[Math.floor(Math.random() * NOTE_SYMBOLS.length)];
  note.style.color = NOTE_COLORS[Math.floor(Math.random() * NOTE_COLORS.length)];
  note.style.left = `${x}px`;
  note.style.top = `${y}px`;
  const driftX = (Math.random() - 0.5) * 44;
  note.style.setProperty('--drift-x', `${driftX}px`);

  document.body.appendChild(note);
  setTimeout(() => {
    note.remove();
  }, 1200);
}

window.addEventListener('pointerdown', (e) => {
  spawnFloatingNote(e.clientX, e.clientY);
}, { passive: true });

// =========================================================
// AudioContext ＆ BGM再生エンジン（4パターン切り替え対応）
// =========================================================
const bgmToggleBtn = document.getElementById('bgm-toggle-btn');
const bgmModeSelect = document.getElementById('bgm-mode-select');
let audioCtx = null;
let bgmTimer = null;
let activeNoiseNode = null;
let isBgmPlaying = false;
let stepIndex = 0;

const MUSICBOX_NOTES = [
  523.25, 659.25, 783.99, 987.77,
  880.00, 783.99, 659.25, 587.33,
  440.00, 523.25, 659.25, 783.99,
  659.25, 587.33, 493.88, 392.00
];

const PIANO_CHORDS = [
  [261.63, 329.63, 392.00, 493.88],
  [220.00, 261.63, 329.63, 392.00],
  [174.61, 220.00, 261.63, 329.63],
  [196.00, 246.94, 293.66, 349.23]
];

async function ensureAudioContext() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }
}

function playTone(freq, type = 'sine', peakGain = 0.06, duration = 1.4) {
  if (!audioCtx || audioCtx.state !== 'running') return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.06);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.05);
}

async function playPomodoroChime() {
  await ensureAudioContext();
  const notes = [523.25, 659.25, 783.99, 1046.50];
  notes.forEach((freq, idx) => {
    setTimeout(() => playTone(freq, 'sine', 0.12, 0.9), idx * 180);
  });
}

function startAmbientNoise(mode) {
  if (!audioCtx || audioCtx.state !== 'running') return;
  const bufferSize = audioCtx.sampleRate * 3;
  const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  const noise = audioCtx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;

  const filter = audioCtx.createBiquadFilter();
  const gain = audioCtx.createGain();

  if (mode === 'rain') {
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    gain.gain.value = 0.07;
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
  } else {
    filter.type = 'lowpass';
    filter.frequency.value = 380;
    gain.gain.value = 0.06;

    const lfo = audioCtx.createOscillator();
    const lfoGain = audioCtx.createGain();
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 0.045;

    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    lfo.start();

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    noise._lfo = lfo;
  }

  noise.start();
  activeNoiseNode = noise;
}

function stopCurrentSound() {
  if (bgmTimer) {
    clearInterval(bgmTimer);
    bgmTimer = null;
  }
  if (activeNoiseNode) {
    try {
      if (activeNoiseNode._lfo) activeNoiseNode._lfo.stop();
      activeNoiseNode.stop();
      activeNoiseNode.disconnect();
    } catch {}
    activeNoiseNode = null;
  }
}

function updateBgmButtonUI() {
  if (!bgmToggleBtn) return;
  if (isBgmPlaying) {
    bgmToggleBtn.textContent = '♪ OFF';
    bgmToggleBtn.classList.add('playing');
  } else {
    bgmToggleBtn.textContent = '♪ ON';
    bgmToggleBtn.classList.remove('playing');
  }
}

async function startBgm() {
  stopCurrentSound();
  isBgmPlaying = true;
  updateBgmButtonUI();

  await ensureAudioContext();
  if (!isBgmPlaying) return;

  const mode = bgmModeSelect ? bgmModeSelect.value : 'musicbox';

  if (mode === 'rain' || mode === 'wave') {
    startAmbientNoise(mode);
  } else if (mode === 'piano') {
    const playChord = () => {
      if (!isBgmPlaying) return;
      const chord = PIANO_CHORDS[stepIndex % PIANO_CHORDS.length];
      chord.forEach((freq, idx) => {
        setTimeout(() => playTone(freq, 'triangle', 0.045, 2.6), idx * 90);
      });
      stepIndex++;
    };
    playChord();
    bgmTimer = setInterval(playChord, 2800);
  } else {
    const playNote = () => {
      if (!isBgmPlaying) return;
      playTone(MUSICBOX_NOTES[stepIndex % MUSICBOX_NOTES.length], 'sine', 0.06, 1.4);
      stepIndex++;
    };
    playNote();
    bgmTimer = setInterval(playNote, 850);
  }
}

function stopBgm() {
  isBgmPlaying = false;
  stopCurrentSound();
  updateBgmButtonUI();
}

if (bgmToggleBtn) {
  bgmToggleBtn.addEventListener('click', () => {
    if (isBgmPlaying) {
      stopBgm();
    } else {
      startBgm();
    }
  });
}

if (bgmModeSelect) {
  bgmModeSelect.addEventListener('change', () => {
    if (isBgmPlaying) {
      startBgm();
    }
  });
}

// =========================================================
// ポモドーロタイマー（25分集中 ＋ 5分休憩）
// =========================================================
const pomodoroBox = document.querySelector('.pomodoro-box');
const pomoPhaseBadge = document.getElementById('pomo-phase-badge');
const pomoTimeEl = document.getElementById('pomo-time');
const pomoStartBtn = document.getElementById('pomo-start-btn');
const pomoResetBtn = document.getElementById('pomo-reset-btn');

const WORK_SECONDS = 25 * 60;
const BREAK_SECONDS = 5 * 60;
let pomoRemaining = WORK_SECONDS;
let pomoIsBreak = false;
let pomoInterval = null;

function renderPomodoro() {
  const mins = String(Math.floor(pomoRemaining / 60)).padStart(2, '0');
  const secs = String(pomoRemaining % 60).padStart(2, '0');
  pomoTimeEl.textContent = `${mins}:${secs}`;
  pomoPhaseBadge.textContent = pomoIsBreak ? '休憩' : '集中';
  pomodoroBox.classList.toggle('break-mode', pomoIsBreak);
  pomoStartBtn.textContent = pomoInterval ? '⏸' : '▶';
}

function togglePomodoro() {
  if (pomoInterval) {
    clearInterval(pomoInterval);
    pomoInterval = null;
    renderPomodoro();
    return;
  }

  ensureAudioContext();
  pomoInterval = setInterval(() => {
    pomoRemaining--;
    if (pomoRemaining <= 0) {
      playPomodoroChime();
      pomoIsBreak = !pomoIsBreak;
      pomoRemaining = pomoIsBreak ? BREAK_SECONDS : WORK_SECONDS;
      if (isNotifyEnabled()) {
        new Notification('ポモドーロタイマー', {
          body: pomoIsBreak ? '25分お疲れさま！5分間休憩しましょう。' : '休憩終了！次の25分集中を始めましょう。'
        });
      }
    }
    renderPomodoro();
  }, 1000);
  renderPomodoro();
}

function resetPomodoro() {
  if (pomoInterval) {
    clearInterval(pomoInterval);
    pomoInterval = null;
  }
  pomoIsBreak = false;
  pomoRemaining = WORK_SECONDS;
  renderPomodoro();
}

if (pomoStartBtn) pomoStartBtn.addEventListener('click', togglePomodoro);
if (pomoResetBtn) pomoResetBtn.addEventListener('click', resetPomodoro);
renderPomodoro();

// =========================================================
// メインタブ切り替え管理
// =========================================================
const mainTabs = document.querySelectorAll('.main-tab');
const tabPanels = document.querySelectorAll('.tab-panel');

mainTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const target = tab.dataset.tab;
    mainTabs.forEach((t) => {
      const isSelected = t === tab;
      t.classList.toggle('active', isSelected);
      t.setAttribute('aria-selected', String(isSelected));
    });
    tabPanels.forEach((panel) => {
      panel.classList.toggle('active', panel.id === `tab-${target}`);
    });
    if (target === 'grades') {
      renderGradesAll();
    }
  });
});

function loadLocalData(key, fallback = []) {
  try {
    const stored = JSON.parse(localStorage.getItem(key));
    return stored !== null ? stored : fallback;
  } catch {
    return fallback;
  }
}

// =========================================================
// 大容量PDF保存用の IndexedDB ヘルパー（数MBのPDFも保存可能）
// =========================================================
const IDB_NAME = 'study-todo-files-db';
const IDB_STORE = 'scopeFiles';

function openFilesDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(IDB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveFileToIdb(id, dataUrl) {
  const idb = await openFilesDb();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(dataUrl, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getFileFromIdb(id) {
  const idb = await openFilesDb();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(id);
    req.onsuccess = () => resolve(req.result || '');
    req.onerror = () => reject(req.error);
  });
}

async function deleteFileFromIdb(id) {
  const idb = await openFilesDb();
  return new Promise((resolve) => {
    const tx = idb.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

// クラウドに大容量PDFを分割保存・復元するヘルパー
const CHUNK_SIZE = 650 * 1024; // 1チャンク約650KB

async function uploadLargeScopeToCloud(uid, scopeItem, dataUrl) {
  const totalChunks = Math.ceil(dataUrl.length / CHUNK_SIZE);
  for (let i = 0; i < totalChunks; i++) {
    const chunk = dataUrl.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
    const chunkRef = doc(db, 'users', uid, 'scopeChunks', `${scopeItem.id}_${i}`);
    await setDoc(chunkRef, { chunk, index: i, scopeId: scopeItem.id });
  }
  const metaRef = doc(db, 'users', uid, 'scopeFiles', scopeItem.id);
  await setDoc(metaRef, {
    id: scopeItem.id,
    title: scopeItem.title,
    type: scopeItem.type,
    totalChunks
  });
}

async function fetchLargeScopeFromCloud(uid, scopeId) {
  const chunksCol = collection(db, 'users', uid, 'scopeChunks');
  const snap = await getDocs(chunksCol);
  const matched = [];
  snap.forEach((d) => {
    const data = d.data();
    if (data.scopeId === scopeId) {
      matched.push(data);
    }
  });
  if (matched.length === 0) return '';
  matched.sort((a, b) => a.index - b.index);
  return matched.map(m => m.chunk).join('');
}

// =========================================================
// 状態データ＆クラウド自動同期ヘルパー
// =========================================================
const TODO_KEY = 'class-todo-items-v1';
const SCOPE_META_KEY = 'class-todo-scopes-meta-v2';
const LEGACY_SCOPE_KEY = 'class-todo-scopes-v1';
const EXAM_KEY = 'class-todo-exams-v3';
const COUNTDOWN_KEY = 'class-todo-countdown-v1';
const NOTIFY_ENABLED_KEY = 'class-todo-notify-enabled-v1';
const NOTIFIED_LOG_KEY = 'class-todo-notified-log-v1';

const DEFAULT_SUBJECTS = [
  '現国', '言文', '数学', '物理', '生物', '化学',
  '歴史', '地理', '公共', 'EC', '論表', '情報', '保健', '家庭'
];

const DEFAULT_AVATAR_SVG = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#dbeafe"/><circle cx="32" cy="24" r="12" fill="#2563eb"/><path d="M12 56c0-11 9-18 20-18s20 7 20 18" fill="#2563eb"/></svg>'
);

function createDefaultExam(name) {
  return {
    id: crypto.randomUUID(),
    name,
    rows: DEFAULT_SUBJECTS.map((subj) => ({
      id: crypto.randomUUID(),
      subject: subj,
      score: '',
      avg: '',
      deviation: '',
      rank: ''
    }))
  };
}

let todos = loadLocalData(TODO_KEY, []);
let scopes = loadLocalData(SCOPE_META_KEY, []);
let exams = loadLocalData(EXAM_KEY, null);
if (!Array.isArray(exams) || exams.length === 0) {
  exams = [createDefaultExam('1学期 中間テスト')];
}
let countdownData = loadLocalData(COUNTDOWN_KEY, { title: '', date: '' });
let userProfile = {
  displayName: '',
  avatarUrl: ''
};

// 旧バージョンの範囲表データがあればIndexedDBへ自動移行
(async () => {
  const legacyScopes = loadLocalData(LEGACY_SCOPE_KEY, []);
  if (Array.isArray(legacyScopes) && legacyScopes.length > 0 && scopes.length === 0) {
    for (const item of legacyScopes) {
      if (item.dataUrl) {
        await saveFileToIdb(item.id, item.dataUrl);
      }
      scopes.push({ id: item.id, title: item.title, type: item.type });
    }
    localStorage.setItem(SCOPE_META_KEY, JSON.stringify(scopes));
    localStorage.removeItem(LEGACY_SCOPE_KEY);
    renderScopes();
  }
})();

let activeExamId = exams[0].id;
let selectedScopeId = scopes.length > 0 ? scopes[0].id : '';
let saveTimer = null;

function persistAllData() {
  localStorage.setItem(TODO_KEY, JSON.stringify(todos));
  localStorage.setItem(SCOPE_META_KEY, JSON.stringify(scopes.map(s => ({
    id: s.id,
    title: s.title,
    type: s.type
  }))));
  localStorage.setItem(EXAM_KEY, JSON.stringify(exams));
  localStorage.setItem(COUNTDOWN_KEY, JSON.stringify(countdownData));

  if (!currentUser) return;

  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      const userDocRef = doc(db, 'users', currentUser.uid);
      await setDoc(userDocRef, {
        todos,
        scopesMeta: scopes.map(s => ({ id: s.id, title: s.title, type: s.type })),
        exams,
        countdown: countdownData,
        profile: userProfile,
        updatedAt: new Date().toISOString()
      }, { merge: true });
    } catch (err) {
      console.error('クラウド保存エラー:', err);
    }
  }, 400);
}

// =========================================================
// テスト日カウントダウン機能
// =========================================================
const countdownDisplay = document.getElementById('countdown-display');
const toggleCountdownEditBtn = document.getElementById('toggle-countdown-edit-btn');
const countdownEditor = document.getElementById('countdown-editor');
const countdownTitleInput = document.getElementById('countdown-title-input');
const countdownDateInput = document.getElementById('countdown-date-input');
const saveCountdownBtn = document.getElementById('save-countdown-btn');
const clearCountdownBtn = document.getElementById('clear-countdown-btn');

function getDaysUntilDue(dueDateStr) {
  if (!dueDateStr) return null;
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m, d] = dueDateStr.split('-').map(Number);
  const dueMidnight = new Date(y, m - 1, d);
  return Math.round((dueMidnight - todayMidnight) / (1000 * 60 * 60 * 24));
}

function renderCountdown() {
  if (!countdownDisplay) return;
  if (!countdownData || !countdownData.date) {
    countdownDisplay.innerHTML = '📅 次のテスト日を設定するとカウントダウンが表示されます';
    return;
  }

  const diff = getDaysUntilDue(countdownData.date);
  const title = escapeHtml(countdownData.title.trim() || '次のテスト');

  if (diff > 0) {
    countdownDisplay.innerHTML = `📅 ${title}（${countdownData.date}）まで <span class="countdown-days-highlight">あと ${diff} 日</span>`;
  } else if (diff === 0) {
    countdownDisplay.innerHTML = `🔥 本日は <strong>${title}</strong> 当日です！応援しています！`;
  } else {
    countdownDisplay.innerHTML = `📅 ${title}（${countdownData.date}）は終了しました（${Math.abs(diff)}日前）`;
  }
}

if (toggleCountdownEditBtn) {
  toggleCountdownEditBtn.addEventListener('click', () => {
    const isHidden = countdownEditor.style.display === 'none' || countdownEditor.style.display === '';
    if (isHidden) {
      countdownTitleInput.value = countdownData.title || '';
      countdownDateInput.value = countdownData.date || '';
      countdownEditor.style.display = 'flex';
    } else {
      countdownEditor.style.display = 'none';
    }
  });
}

if (saveCountdownBtn) {
  saveCountdownBtn.addEventListener('click', () => {
    const date = countdownDateInput.value;
    if (!date) {
      alert('テストの日付を選択してください。');
      return;
    }
    countdownData = {
      title: countdownTitleInput.value.trim() || '次のテスト',
      date
    };
    persistAllData();
    renderCountdown();
    countdownEditor.style.display = 'none';
  });
}

if (clearCountdownBtn) {
  clearCountdownBtn.addEventListener('click', () => {
    countdownData = { title: '', date: '' };
    persistAllData();
    renderCountdown();
    countdownEditor.style.display = 'none';
  });
}

renderCountdown();

// =========================================================
// 締切計算＆通知機能
// =========================================================
const notifyToggleBtn = document.getElementById('notify-toggle-btn');
const deadlineBanner = document.getElementById('deadline-banner');

function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isNotifyEnabled() {
  return (
    'Notification' in window &&
    Notification.permission === 'granted' &&
    localStorage.getItem(NOTIFY_ENABLED_KEY) === 'true'
  );
}

function updateNotifyButtonUI() {
  if (!notifyToggleBtn) return;
  if (!('Notification' in window)) {
    notifyToggleBtn.style.display = 'none';
    return;
  }
  if (isNotifyEnabled()) {
    notifyToggleBtn.textContent = '🔔 通知ON';
    notifyToggleBtn.classList.add('enabled');
  } else {
    notifyToggleBtn.textContent = '🔔 通知OFF';
    notifyToggleBtn.classList.remove('enabled');
  }
}

if (notifyToggleBtn) {
  updateNotifyButtonUI();
  notifyToggleBtn.addEventListener('click', async () => {
    if (!('Notification' in window)) {
      alert('お使いのブラウザは通知機能に対応していません。');
      return;
    }

    if (isNotifyEnabled()) {
      localStorage.setItem(NOTIFY_ENABLED_KEY, 'false');
      updateNotifyButtonUI();
      return;
    }

    let permission = Notification.permission;
    if (permission === 'default') {
      permission = await Notification.requestPermission();
    }

    if (permission === 'granted') {
      localStorage.setItem(NOTIFY_ENABLED_KEY, 'true');
      updateNotifyButtonUI();
      new Notification('学習＆ToDo管理', {
        body: '締切1日前のリマインダー通知がオンになりました！'
      });
      checkAndSendTomorrowNotifications();
    } else {
      alert('ブラウザの設定で通知がブロックされています。アドレスバー左の鍵アイコン等から通知を許可してください。');
    }
  });
}

function checkAndSendTomorrowNotifications() {
  if (!isNotifyEnabled()) return;

  const todayStr = getTodayDateString();
  const notifiedLog = loadLocalData(NOTIFIED_LOG_KEY, {});
  const targets = todos.filter((todo) => {
    if (todo.completed || !todo.dueDate) return false;
    const diff = getDaysUntilDue(todo.dueDate);
    return diff !== null && diff <= 1;
  });

  const newTargets = targets.filter((todo) => {
    const key = `${todo.id}_${todo.dueDate}_${todayStr}`;
    return !notifiedLog[key];
  });

  if (newTargets.length === 0) return;

  for (const todo of newTargets) {
    const diff = getDaysUntilDue(todo.dueDate);
    let prefix = '【締切1日前】';
    if (diff === 0) prefix = '【今日が締切】';
    if (diff < 0) prefix = '【期限切れ】';

    new Notification(`${prefix} ${todo.text}`, {
      body: `締切日: ${todo.dueDate}`
    });

    const key = `${todo.id}_${todo.dueDate}_${todayStr}`;
    notifiedLog[key] = true;
  }

  localStorage.setItem(NOTIFIED_LOG_KEY, JSON.stringify(notifiedLog));
}

function renderDeadlineBanner() {
  if (!deadlineBanner) return;

  const upcoming = todos
    .filter((todo) => {
      if (todo.completed || !todo.dueDate) return false;
      const diff = getDaysUntilDue(todo.dueDate);
      return diff !== null && diff <= 7;
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  if (upcoming.length === 0) {
    deadlineBanner.style.display = 'none';
    deadlineBanner.replaceChildren();
    return;
  }

  const hasUrgent = upcoming.some((t) => getDaysUntilDue(t.dueDate) <= 1);
  deadlineBanner.className = 'deadline-banner' + (hasUrgent ? ' urgent' : '');
  deadlineBanner.style.display = 'block';
  deadlineBanner.replaceChildren();

  const header = document.createElement('div');
  header.className = 'deadline-banner-header';
  header.textContent = `⏰ 締切が近いタスク（1週間以内）が ${upcoming.length}件 あります`;

  const list = document.createElement('ul');
  list.className = 'deadline-banner-list';

  for (const todo of upcoming) {
    const diff = getDaysUntilDue(todo.dueDate);
    const li = document.createElement('li');
    li.className = 'deadline-banner-item';

    const subjPrefix = todo.subject ? `[${todo.subject}] ` : '';
    const nameSpan = document.createElement('span');
    nameSpan.textContent = `・${subjPrefix}${todo.text}（${todo.dueDate}）`;

    const tag = document.createElement('span');
    if (diff < 0) {
      tag.className = 'deadline-tag overdue';
      tag.textContent = `${Math.abs(diff)}日オーバー`;
    } else if (diff === 0) {
      tag.className = 'deadline-tag overdue';
      tag.textContent = '今日まで！';
    } else if (diff === 1) {
      tag.className = 'deadline-tag tomorrow';
      tag.textContent = 'あと1日（明日）';
    } else {
      tag.className = 'deadline-tag week';
      tag.textContent = `あと${diff}日`;
    }

    li.append(nameSpan, tag);
    list.append(li);
  }

  deadlineBanner.append(header, list);
}

// =========================================================
// Googleログイン・ログアウト＆プロフィール編集
// =========================================================
const loggedOutView = document.getElementById('logged-out-view');
const loggedInView = document.getElementById('logged-in-view');
const userNameEl = document.getElementById('user-name');
const userAvatarEl = document.getElementById('user-avatar');
const storageStatusEl = document.getElementById('storage-status');

const profileEditor = document.getElementById('profile-editor');
const openProfileBtn = document.getElementById('open-profile-btn');
const previewAvatarEl = document.getElementById('preview-avatar');
const avatarFileInput = document.getElementById('avatar-file-input');
const editDisplayNameInput = document.getElementById('edit-display-name');
const saveProfileBtn = document.getElementById('save-profile-btn');
const cancelProfileBtn = document.getElementById('cancel-profile-btn');

const loginGoogleBtn = document.getElementById('login-google-btn');
const logoutBtn = document.getElementById('logout-btn');

let pendingAvatarDataUrl = '';

userAvatarEl.src = DEFAULT_AVATAR_SVG;
previewAvatarEl.src = DEFAULT_AVATAR_SVG;
userAvatarEl.onerror = () => { userAvatarEl.src = DEFAULT_AVATAR_SVG; };
previewAvatarEl.onerror = () => { previewAvatarEl.src = DEFAULT_AVATAR_SVG; };

function showLoggedOutState() {
  loggedOutView.style.display = 'flex';
  loggedInView.style.display = 'none';
  profileEditor.style.display = 'none';
  userProfile = { displayName: '', avatarUrl: '' };
  pendingAvatarDataUrl = '';
  userNameEl.textContent = 'ユーザー';
  userAvatarEl.src = DEFAULT_AVATAR_SVG;
  previewAvatarEl.src = DEFAULT_AVATAR_SVG;
  storageStatusEl.textContent = '未ログイン（このブラウザに一時保存中・ログインするとクラウド同期されます）';
}

function showLoggedInState() {
  loggedOutView.style.display = 'none';
  loggedInView.style.display = 'flex';
  updateProfileUI();
  storageStatusEl.textContent = '☁️ クラウド同期中（他の端末からも同じデータが見られます）';
}

function updateProfileUI() {
  if (!currentUser) {
    showLoggedOutState();
    return;
  }
  const nameToShow = userProfile.displayName || currentUser.displayName || currentUser.email || 'ユーザー';
  const avatarToShow = userProfile.avatarUrl || currentUser.photoURL || DEFAULT_AVATAR_SVG;
  userNameEl.textContent = nameToShow;
  userAvatarEl.src = avatarToShow;
}

function resizeAvatarImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');

        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

if (openProfileBtn) {
  openProfileBtn.addEventListener('click', () => {
    if (!currentUser) return;
    const isClosed = profileEditor.style.display === 'none' || profileEditor.style.display === '';
    if (isClosed) {
      const currentName = userProfile.displayName || currentUser.displayName || '';
      const currentAvatar = userProfile.avatarUrl || currentUser.photoURL || DEFAULT_AVATAR_SVG;
      editDisplayNameInput.value = currentName;
      previewAvatarEl.src = currentAvatar;
      pendingAvatarDataUrl = userProfile.avatarUrl || '';
      profileEditor.style.display = 'block';
    } else {
      profileEditor.style.display = 'none';
    }
  });
}

if (avatarFileInput) {
  avatarFileInput.addEventListener('change', async () => {
    const file = avatarFileInput.files[0];
    if (!file) return;
    try {
      pendingAvatarDataUrl = await resizeAvatarImage(file);
      previewAvatarEl.src = pendingAvatarDataUrl;
    } catch {
      alert('画像の読み込みに失敗しました。');
    }
  });
}

if (saveProfileBtn) {
  saveProfileBtn.addEventListener('click', () => {
    const newName = editDisplayNameInput.value.trim();
    if (newName) {
      userProfile.displayName = newName;
    }
    if (pendingAvatarDataUrl) {
      userProfile.avatarUrl = pendingAvatarDataUrl;
    }
    updateProfileUI();
    persistAllData();
    profileEditor.style.display = 'none';
  });
}

if (cancelProfileBtn) {
  cancelProfileBtn.addEventListener('click', () => {
    profileEditor.style.display = 'none';
  });
}

if (loginGoogleBtn) {
  loginGoogleBtn.addEventListener('click', async () => {
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err) {
      alert('Googleログインに失敗しました: ' + err.message);
    }
  });
}

if (logoutBtn) {
  logoutBtn.addEventListener('click', async () => {
    try {
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }
      currentUser = null;
      showLoggedOutState();
      await signOut(auth);
    } catch (err) {
      alert('ログアウトに失敗しました: ' + err.message);
    }
  });
}

onAuthStateChanged(auth, (user) => {
  currentUser = user;
  if (unsubscribeSnapshot) {
    unsubscribeSnapshot();
    unsubscribeSnapshot = null;
  }

  if (user) {
    userProfile = {
      displayName: user.displayName || '',
      avatarUrl: user.photoURL || ''
    };
    showLoggedInState();

    const userDocRef = doc(db, 'users', user.uid);
    unsubscribeSnapshot = onSnapshot(userDocRef, (snap) => {
      if (!currentUser) return;
      if (snap.exists()) {
        const data = snap.data();
        if (data.profile) {
          userProfile = {
            displayName: data.profile.displayName || user.displayName || '',
            avatarUrl: data.profile.avatarUrl || user.photoURL || ''
          };
          updateProfileUI();
        }
        if (Array.isArray(data.todos)) todos = data.todos;
        if (Array.isArray(data.scopesMeta)) {
          scopes = data.scopesMeta;
          localStorage.setItem(SCOPE_META_KEY, JSON.stringify(scopes));
        }
        if (data.countdown) {
          countdownData = data.countdown;
          localStorage.setItem(COUNTDOWN_KEY, JSON.stringify(countdownData));
          renderCountdown();
        }
        if (Array.isArray(data.exams) && data.exams.length > 0) {
          exams = data.exams;
          if (!exams.some(e => e.id === activeExamId)) {
            activeExamId = exams[0].id;
          }
        }
        renderTodos();
        renderScopes();
        renderGradesAll();
      } else {
        persistAllData();
      }
    });
  } else {
    showLoggedOutState();
  }
});

// =========================================================
// タブ1：ToDoリスト機能（教科タグ・絞り込み対応）
// =========================================================
const todoForm = document.getElementById('todo-form');
const todoInput = document.getElementById('todo-input');
const subjectInput = document.getElementById('todo-subject');
const priorityInput = document.getElementById('todo-priority');
const dateInput = document.getElementById('todo-date');
const todoList = document.getElementById('todo-list');
const emptyMessage = document.getElementById('empty-message');
const taskCount = document.getElementById('task-count');
const navTodoBadge = document.getElementById('nav-todo-badge');
const subjectFilterSelect = document.getElementById('subject-filter-select');
const sortSelect = document.getElementById('sort-select');
const filterButtons = document.querySelectorAll('.filter-btn');
const clearCompletedBtn = document.getElementById('clear-completed-btn');

let currentFilter = 'all';
let currentSubjectFilter = 'all';
let currentSort = 'newest';
const PRIORITY_LABELS = { high: '高', medium: '中', low: '低' };
const PRIORITY_WEIGHT = { high: 3, medium: 2, low: 1 };

renderTodos();

todoForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = todoInput.value.trim();
  if (!text) return;

  todos.unshift({
    id: crypto.randomUUID(),
    text,
    subject: subjectInput.value || '',
    priority: priorityInput.value || 'medium',
    dueDate: dateInput.value || '',
    completed: false
  });

  todoInput.value = '';
  subjectInput.value = '';
  priorityInput.value = 'medium';
  dateInput.value = '';
  persistAllData();
  renderTodos();
  todoInput.focus();
});

filterButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    filterButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    renderTodos();
  });
});

if (subjectFilterSelect) {
  subjectFilterSelect.addEventListener('change', () => {
    currentSubjectFilter = subjectFilterSelect.value;
    renderTodos();
  });
}

sortSelect.addEventListener('change', () => {
  currentSort = sortSelect.value;
  renderTodos();
});

clearCompletedBtn.addEventListener('click', () => {
  const count = todos.filter(t => t.completed).length;
  if (count > 0 && confirm(`完了済みのタスク（${count}件）をすべて削除しますか？`)) {
    todos = todos.filter(t => !t.completed);
    persistAllData();
    renderTodos();
  }
});

function startEditing(todo, contentElement, textElement) {
  const editInput = document.createElement('input');
  editInput.type = 'text';
  editInput.className = 'edit-input';
  editInput.value = todo.text;
  editInput.maxLength = 100;

  let finished = false;
  const finishEdit = (save) => {
    if (finished) return;
    finished = true;
    const newText = editInput.value.trim();
    if (save && newText) {
      todo.text = newText;
      persistAllData();
    }
    renderTodos();
  };

  editInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') finishEdit(true);
    if (e.key === 'Escape') finishEdit(false);
  });
  editInput.addEventListener('blur', () => finishEdit(true));

  contentElement.replaceChild(editInput, textElement);
  editInput.focus();
  editInput.select();
}

function renderTodos() {
  renderDeadlineBanner();
  checkAndSendTomorrowNotifications();

  todoList.replaceChildren();

  const remainingCount = todos.filter(t => !t.completed).length;
  const completedCount = todos.length - remainingCount;
  taskCount.textContent = `残り ${remainingCount}件 / 全 ${todos.length}件`;
  if (navTodoBadge) navTodoBadge.textContent = String(remainingCount);
  clearCompletedBtn.hidden = completedCount === 0;

  let displayTodos = todos.filter((todo) => {
    if (currentFilter === 'active' && todo.completed) return false;
    if (currentFilter === 'completed' && !todo.completed) return false;
    if (currentSubjectFilter !== 'all' && (todo.subject || '') !== currentSubjectFilter) return false;
    return true;
  });

  if (currentSort === 'due') {
    displayTodos = [...displayTodos].sort((a, b) => {
      if (!a.dueDate && !b.dueDate) return 0;
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate.localeCompare(b.dueDate);
    });
  } else if (currentSort === 'priority') {
    displayTodos = [...displayTodos].sort((a, b) => {
      return PRIORITY_WEIGHT[b.priority || 'medium'] - PRIORITY_WEIGHT[a.priority || 'medium'];
    });
  }

  for (const todo of displayTodos) {
    const item = document.createElement('li');
    item.className = 'todo-item' + (todo.completed ? ' completed' : '');

    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = Boolean(todo.completed);
    check.addEventListener('change', () => {
      todo.completed = check.checked;
      persistAllData();
      renderTodos();
    });

    const priorityKey = todo.priority || 'medium';
    const badge = document.createElement('span');
    badge.className = `priority-badge priority-${priorityKey}`;
    badge.textContent = PRIORITY_LABELS[priorityKey];

    item.append(check, badge);

    if (todo.subject) {
      const subjTag = document.createElement('span');
      subjTag.className = 'subject-tag';
      subjTag.textContent = todo.subject;
      item.append(subjTag);
    }

    const content = document.createElement('div');
    content.className = 'todo-content';

    const text = document.createElement('span');
    text.className = 'todo-text';
    text.textContent = todo.text;
    text.addEventListener('dblclick', () => startEditing(todo, content, text));
    content.append(text);

    if (todo.dueDate) {
      const due = document.createElement('span');
      const diff = getDaysUntilDue(todo.dueDate);
      const overdue = !todo.completed && diff !== null && diff < 0;
      const soon = !todo.completed && diff !== null && diff >= 0 && diff <= 7;

      due.className = 'todo-due' + (overdue ? ' overdue' : (soon ? ' soon' : ''));
      let suffix = '';
      if (overdue) suffix = '（期限切れ）';
      else if (!todo.completed && diff === 0) suffix = '（今日まで）';
      else if (!todo.completed && diff === 1) suffix = '（明日まで）';
      else if (soon) suffix = `（あと${diff}日）`;

      due.textContent = `期限: ${todo.dueDate}${suffix}`;
      content.append(due);
    }

    const actions = document.createElement('div');
    actions.className = 'item-actions';

    const editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.className = 'edit-button';
    editButton.textContent = '編集';
    editButton.addEventListener('click', () => startEditing(todo, content, text));

    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'delete-button';
    deleteButton.textContent = '削除';
    deleteButton.addEventListener('click', () => {
      if (confirm(`「${todo.text}」を削除しますか？`)) {
        todos = todos.filter(t => t.id !== todo.id);
        persistAllData();
        renderTodos();
      }
    });

    actions.append(editButton, deleteButton);
    item.append(content, actions);
    todoList.append(item);
  }

  emptyMessage.hidden = displayTodos.length > 0;
}

setInterval(() => {
  renderCountdown();
  renderDeadlineBanner();
  checkAndSendTomorrowNotifications();
}, 60 * 60 * 1000);

// =========================================================
// タブ2：テスト範囲表アップロード＆表示（大容量PDF対応）
// =========================================================
const scopeForm = document.getElementById('scope-form');
const scopeTitleInput = document.getElementById('scope-title');
const scopeFileInput = document.getElementById('scope-file');
const scopeSubmitBtn = document.getElementById('scope-submit-btn');
const scopeSelect = document.getElementById('scope-select');
const scopeViewer = document.getElementById('scope-viewer');

renderScopes();

function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxWidth = 1200;
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

scopeForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = scopeTitleInput.value.trim();
  const file = scopeFileInput.files[0];
  if (!title || !file) return;

  scopeSubmitBtn.disabled = true;
  scopeSubmitBtn.textContent = '保存中...';

  try {
    let dataUrl = '';
    const isPdf = file.type === 'application/pdf';

    if (isPdf) {
      if (file.size > 15 * 1024 * 1024) {
        alert('PDFファイルは15MB以下のものを選んでください。');
        return;
      }
      dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    } else {
      dataUrl = await compressImage(file);
    }

    const newScope = {
      id: crypto.randomUUID(),
      title,
      type: isPdf ? 'pdf' : 'image'
    };

    // 大容量ファイル本体をブラウザのIndexedDBへ保存
    await saveFileToIdb(newScope.id, dataUrl);

    // ログイン中はクラウドへも分割アップロード
    if (currentUser) {
      await uploadLargeScopeToCloud(currentUser.uid, newScope, dataUrl);
    }

    scopes.unshift(newScope);
    selectedScopeId = newScope.id;
    persistAllData();

    scopeTitleInput.value = '';
    scopeFileInput.value = '';
    await renderScopes();
  } catch (err) {
    console.error(err);
    alert('ファイルの保存に失敗しました。容量が大きすぎる可能性があります。');
  } finally {
    scopeSubmitBtn.disabled = false;
    scopeSubmitBtn.textContent = 'アップロード';
  }
});

scopeSelect.addEventListener('change', () => {
  selectedScopeId = scopeSelect.value;
  renderScopes();
});

async function renderScopes() {
  scopeSelect.replaceChildren();
  scopeViewer.replaceChildren();

  if (scopes.length === 0) {
    scopeSelect.hidden = true;
    const p = document.createElement('p');
    p.className = 'empty-message';
    p.textContent = '範囲表はまだアップロードされていません。';
    scopeViewer.append(p);
    return;
  }

  scopeSelect.hidden = false;
  for (const s of scopes) {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = s.title;
    opt.selected = s.id === selectedScopeId;
    scopeSelect.append(opt);
  }

  const current = scopes.find(s => s.id === selectedScopeId) || scopes[0];
  selectedScopeId = current.id;

  const header = document.createElement('div');
  header.className = 'scope-viewer-header';

  const titleEl = document.createElement('span');
  titleEl.className = 'scope-viewer-title';
  titleEl.textContent = current.title;

  const delBtn = document.createElement('button');
  delBtn.type = 'button';
  delBtn.className = 'delete-button';
  delBtn.textContent = 'この範囲表を削除';
  delBtn.addEventListener('click', async () => {
    if (confirm(`「${current.title}」を削除しますか？`)) {
      await deleteFileFromIdb(current.id);
      if (currentUser) {
        try {
          await deleteDoc(doc(db, 'users', currentUser.uid, 'scopeFiles', current.id));
        } catch {}
      }
      scopes = scopes.filter(s => s.id !== current.id);
      selectedScopeId = scopes.length > 0 ? scopes[0].id : '';
      persistAllData();
      renderScopes();
    }
  });

  header.append(titleEl, delBtn);
  scopeViewer.append(header);

  // 本体データをIndexedDBから取得（別端末の場合はクラウドから復元）
  let dataUrl = await getFileFromIdb(current.id);
  if (!dataUrl && currentUser) {
    const loadingMsg = document.createElement('p');
    loadingMsg.className = 'empty-message';
    loadingMsg.textContent = 'クラウドから範囲表データを読み込んでいます...';
    scopeViewer.append(loadingMsg);

    dataUrl = await fetchLargeScopeFromCloud(currentUser.uid, current.id);
    loadingMsg.remove();
    if (dataUrl) {
      await saveFileToIdb(current.id, dataUrl);
    }
  }

  if (!dataUrl) {
    const errP = document.createElement('p');
    errP.className = 'empty-message';
    errP.textContent = 'ファイルデータが見つかりませんでした。再度アップロードしてください。';
    scopeViewer.append(errP);
    return;
  }

  if (current.type === 'pdf') {
    const iframe = document.createElement('iframe');
    iframe.className = 'scope-pdf';
    iframe.src = dataUrl;
    iframe.title = current.title;
    scopeViewer.append(iframe);
  } else {
    const img = document.createElement('img');
    img.className = 'scope-image';
    img.src = dataUrl;
    img.alt = current.title;
    scopeViewer.append(img);
  }
}

// =========================================================
// タブ3：直接編集できる成績シート＆全体/教科別グラフ
// =========================================================
const chartTitle = document.getElementById('chart-title');
const chartModeBtns = document.querySelectorAll('.chart-mode-btn');
const subjectFilterBar = document.getElementById('subject-filter-bar');

const examTabsBar = document.getElementById('exam-tabs-bar');
const addExamBtn = document.getElementById('add-exam-btn');
const currentExamNameInput = document.getElementById('current-exam-name');
const deleteExamBtn = document.getElementById('delete-exam-btn');
const sheetTbody = document.getElementById('sheet-tbody');
const sheetTfoot = document.getElementById('sheet-tfoot');
const addSheetRowBtn = document.getElementById('add-sheet-row-btn');

let selectedSubject = 'ALL';
let chartMode = 'score';
let chartInstance = null;

renderGradesAll();

addExamBtn.addEventListener('click', () => {
  const newName = `第${exams.length + 1}回 テスト`;
  const newExam = createDefaultExam(newName);
  exams.push(newExam);
  activeExamId = newExam.id;
  persistAllData();
  renderGradesAll();
  currentExamNameInput.focus();
  currentExamNameInput.select();
});

currentExamNameInput.addEventListener('input', () => {
  const exam = exams.find(e => e.id === activeExamId);
  if (!exam) return;
  exam.name = currentExamNameInput.value;
  persistAllData();
  renderExamTabs();
  renderChart();
});

deleteExamBtn.addEventListener('click', () => {
  if (exams.length <= 1) {
    alert('最後の1件のテストシートは削除できません。内容を書き換えて使ってください。');
    return;
  }
  const exam = exams.find(e => e.id === activeExamId);
  if (exam && confirm(`「${exam.name || '無題のテスト'}」のシートを削除しますか？`)) {
    exams = exams.filter(e => e.id !== activeExamId);
    activeExamId = exams[exams.length - 1].id;
    persistAllData();
    renderGradesAll();
  }
});

addSheetRowBtn.addEventListener('click', () => {
  const exam = exams.find(e => e.id === activeExamId);
  if (!exam) return;
  exam.rows.push({
    id: crypto.randomUUID(),
    subject: '',
    score: '',
    avg: '',
    deviation: '',
    rank: ''
  });
  persistAllData();
  renderSheet();
  const lastSubjectInput = sheetTbody.querySelector('tr:last-child .cell-subject');
  if (lastSubjectInput) lastSubjectInput.focus();
});

chartModeBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    chartModeBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    chartMode = btn.dataset.mode;
    renderChart();
  });
});

function renderGradesAll() {
  renderExamTabs();
  renderSheet();
  renderSubjectFilterBar();
  renderChart();
}

function renderExamTabs() {
  examTabsBar.replaceChildren();
  for (const exam of exams) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'exam-pill' + (exam.id === activeExamId ? ' active' : '');
    btn.textContent = exam.name.trim() || '（無題のテスト）';
    btn.addEventListener('click', () => {
      activeExamId = exam.id;
      renderExamTabs();
      renderSheet();
    });
    examTabsBar.append(btn);
  }
}

function renderSheet() {
  const exam = exams.find(e => e.id === activeExamId) || exams[0];
  activeExamId = exam.id;
  if (document.activeElement !== currentExamNameInput) {
    currentExamNameInput.value = exam.name;
  }

  sheetTbody.replaceChildren();

  for (const row of exam.rows) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><input type="text" class="cell-input cell-subject" value="${escapeHtml(row.subject)}" placeholder="教科名" maxlength="20"></td>
      <td><input type="number" class="cell-input cell-score" value="${row.score}" min="0" max="1000" step="0.1" placeholder="-"></td>
      <td><input type="number" class="cell-input cell-avg" value="${row.avg}" min="0" max="1000" step="0.1" placeholder="-"></td>
      <td><input type="number" class="cell-input cell-dev" value="${row.deviation}" min="0" max="100" step="0.1" placeholder="-"></td>
      <td><input type="number" class="cell-input cell-rank" value="${row.rank}" min="1" max="10000" placeholder="-"></td>
      <td><button type="button" class="remove-row-btn" title="行を削除">×</button></td>
    `;

    const subjectEl = tr.querySelector('.cell-subject');
    const scoreEl = tr.querySelector('.cell-score');
    const avgEl = tr.querySelector('.cell-avg');
    const devEl = tr.querySelector('.cell-dev');
    const rankEl = tr.querySelector('.cell-rank');

    subjectEl.addEventListener('input', () => {
      row.subject = subjectEl.value;
      persistAllData();
      renderSubjectFilterBar();
      renderChart();
    });

    scoreEl.addEventListener('input', () => {
      row.score = scoreEl.value;
      persistAllData();
      renderSheetSummary(exam);
      renderChart();
    });

    avgEl.addEventListener('input', () => {
      row.avg = avgEl.value;
      persistAllData();
      renderSheetSummary(exam);
      renderChart();
    });

    devEl.addEventListener('input', () => {
      row.deviation = devEl.value;
      persistAllData();
      renderSheetSummary(exam);
      renderChart();
    });

    rankEl.addEventListener('input', () => {
      row.rank = rankEl.value;
      persistAllData();
    });

    tr.querySelector('.remove-row-btn').addEventListener('click', () => {
      if (exam.rows.length <= 1) return;
      exam.rows = exam.rows.filter(r => r.id !== row.id);
      persistAllData();
      renderSheet();
      renderSubjectFilterBar();
      renderChart();
    });

    sheetTbody.append(tr);
  }

  renderSheetSummary(exam);
}

function renderSheetSummary(exam) {
  const validScores = exam.rows.map(r => r.score).filter(v => v !== '').map(Number);
  const validAvgs = exam.rows.map(r => r.avg).filter(v => v !== '').map(Number);
  const validDevs = exam.rows.map(r => r.deviation).filter(v => v !== '').map(Number);

  const totalScore = validScores.length > 0
    ? Math.round(validScores.reduce((a, b) => a + b, 0) * 10) / 10
    : '-';
  const totalAvg = validAvgs.length > 0
    ? Math.round(validAvgs.reduce((a, b) => a + b, 0) * 10) / 10
    : '-';
  const meanDev = validDevs.length > 0
    ? Math.round((validDevs.reduce((a, b) => a + b, 0) / validDevs.length) * 10) / 10
    : '-';

  sheetTfoot.innerHTML = `
    <tr>
      <td>合計 / 平均（${validScores.length}教科）</td>
      <td>${totalScore !== '-' ? totalScore + '点' : '-'}</td>
      <td>${totalAvg !== '-' ? totalAvg + '点' : '-'}</td>
      <td>平均 ${meanDev}</td>
      <td>-</td>
      <td></td>
    </tr>
  `;
}

function renderSubjectFilterBar() {
  subjectFilterBar.replaceChildren();

  const allSubjects = new Set();
  for (const exam of exams) {
    for (const r of exam.rows) {
      if (r.subject.trim()) allSubjects.add(r.subject.trim());
    }
  }

  const options = ['ALL', ...allSubjects];
  if (!options.includes(selectedSubject)) selectedSubject = 'ALL';

  for (const subj of options) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'subject-chip' + (selectedSubject === subj ? ' active' : '');
    btn.textContent = subj === 'ALL' ? '全体（合計・平均）' : subj;
    btn.addEventListener('click', () => {
      selectedSubject = subj;
      renderSubjectFilterBar();
      renderChart();
    });
    subjectFilterBar.append(btn);
  }
}

function renderChart() {
  if (typeof Chart === 'undefined') return;
  const ctx = document.getElementById('grade-chart').getContext('2d');
  if (chartInstance) chartInstance.destroy();

  const labels = exams.map(e => e.name.trim() || '無題');

  if (selectedSubject === 'ALL') {
    if (chartMode === 'deviation') {
      chartTitle.textContent = '全体の平均偏差値 推移';
      const dataDevs = exams.map((exam) => {
        const vals = exam.rows.map(r => r.deviation).filter(v => v !== '').map(Number);
        if (vals.length === 0) return null;
        return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
      });

      chartInstance = new Chart(ctx, {
        type: 'line',
        data: {
          labels,
          datasets: [{
            label: '全教科の平均偏差値',
            data: dataDevs,
            borderColor: '#059669',
            backgroundColor: 'rgba(5, 150, 105, 0.12)',
            borderWidth: 3,
            pointRadius: 5,
            tension: 0.2,
            fill: true,
            spanGaps: true
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { y: { suggestedMin: 35, suggestedMax: 75 } }
        }
      });
    } else {
      chartTitle.textContent = '全体の合計点・平均合計点 推移';
      const totalScores = exams.map((exam) => {
        const vals = exam.rows.map(r => r.score).filter(v => v !== '').map(Number);
        if (vals.length === 0) return null;
        return Math.round(vals.reduce((a, b) => a + b, 0) * 10) / 10;
      });
      const totalAvgs = exams.map((exam) => {
        const vals = exam.rows.map(r => r.avg).filter(v => v !== '').map(Number);
        if (vals.length === 0) return null;
        return Math.round(vals.reduce((a, b) => a + b, 0) * 10) / 10;
      });

      chartInstance = new Chart(ctx, {
        type: 'line',
        data: {
          labels,
          datasets: [
            {
              label: '合計点',
              data: totalScores,
              borderColor: '#2563eb',
              backgroundColor: 'rgba(37, 99, 235, 0.1)',
              borderWidth: 3,
              pointRadius: 5,
              tension: 0.2,
              fill: true,
              spanGaps: true
            },
            {
              label: '平均点合計',
              data: totalAvgs,
              borderColor: '#9ca3af',
              borderDash: [5, 5],
              borderWidth: 2,
              pointRadius: 4,
              tension: 0.2,
              fill: false,
              spanGaps: true
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { y: { beginAtZero: true } }
        }
      });
    }
  } else {
    if (chartMode === 'deviation') {
      chartTitle.textContent = `${selectedSubject}の偏差値 推移`;
      const subjDevs = exams.map((exam) => {
        const row = exam.rows.find(r => r.subject.trim() === selectedSubject);
        return row && row.deviation !== '' ? Number(row.deviation) : null;
      });

      chartInstance = new Chart(ctx, {
        type: 'line',
        data: {
          labels,
          datasets: [{
            label: `${selectedSubject}の偏差値`,
            data: subjDevs,
            borderColor: '#059669',
            backgroundColor: 'rgba(5, 150, 105, 0.12)',
            borderWidth: 3,
            pointRadius: 5,
            tension: 0.2,
            fill: true,
            spanGaps: true
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { y: { suggestedMin: 35, suggestedMax: 75 } }
        }
      });
    } else {
      chartTitle.textContent = `${selectedSubject}の点数・平均点 推移`;
      const subjScores = exams.map((exam) => {
        const row = exam.rows.find(r => r.subject.trim() === selectedSubject);
        return row && row.score !== '' ? Number(row.score) : null;
      });
      const subjAvgs = exams.map((exam) => {
        const row = exam.rows.find(r => r.subject.trim() === selectedSubject);
        return row && row.avg !== '' ? Number(row.avg) : null;
      });

      chartInstance = new Chart(ctx, {
        type: 'line',
        data: {
          labels,
          datasets: [
            {
              label: `${selectedSubject}の点数`,
              data: subjScores,
              borderColor: '#2563eb',
              backgroundColor: 'rgba(37, 99, 235, 0.1)',
              borderWidth: 3,
              pointRadius: 5,
              tension: 0.2,
              fill: true,
              spanGaps: true
            },
            {
              label: '平均点',
              data: subjAvgs,
              borderColor: '#9ca3af',
              borderDash: [5, 5],
              borderWidth: 2,
              pointRadius: 4,
              tension: 0.2,
              fill: false,
              spanGaps: true
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { y: { beginAtZero: true, suggestedMax: 100 } }
        }
      });
    }
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}