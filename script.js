// =========================================================
// メインタブ切り替え管理
// =========================================================
const mainTabs = document.querySelectorAll('.main-tab');
const tabPanels = document.querySelectorAll('.tab-panel');

mainTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const target = tab.dataset.tab;
    const firebaseConfig = {
    apiKey: "AIzaSyATwaSWo67CHrhDVuX-cQGD6mpRXtgnB8k",
    authDomain: "study-todo-app-605cc.firebaseapp.com",
    projectId: "study-todo-app-605cc",
    storageBucket: "study-todo-app-605cc.firebasestorage.app",
    messagingSenderId: "90454164229",
    appId: "1:90454164229:web:6d015a83b5ef15cf96ed6c"
    };
    mainTabs.forEach((t) => {
      const isSelected = t === tab;
      t.classList.toggle('active', isSelected);
      t.setAttribute('aria-selected', String(isSelected));
    });

    tabPanels.forEach((panel) => {
      const isTarget = panel.id === `tab-${target}`;
      panel.classList.toggle('active', isTarget);
    });

    if (target === 'grades') {
      renderGradesAll();
    }
  });
});

function loadData(key, fallback = []) {
  try {
    const stored = JSON.parse(localStorage.getItem(key));
    return stored !== null ? stored : fallback;
  } catch {
    return fallback;
  }
}

// =========================================================
// タブ1：ToDoリスト機能
// =========================================================
const TODO_KEY = 'class-todo-items-v1';
const todoForm = document.getElementById('todo-form');
const todoInput = document.getElementById('todo-input');
const priorityInput = document.getElementById('todo-priority');
const dateInput = document.getElementById('todo-date');
const todoList = document.getElementById('todo-list');
const emptyMessage = document.getElementById('empty-message');
const taskCount = document.getElementById('task-count');
const navTodoBadge = document.getElementById('nav-todo-badge');
const sortSelect = document.getElementById('sort-select');
const filterButtons = document.querySelectorAll('.filter-btn');
const clearCompletedBtn = document.getElementById('clear-completed-btn');

let todos = loadData(TODO_KEY, []);
let currentFilter = 'all';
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
    priority: priorityInput.value || 'medium',
    dueDate: dateInput.value || '',
    completed: false
  });

  todoInput.value = '';
  priorityInput.value = 'medium';
  dateInput.value = '';
  saveTodos();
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

sortSelect.addEventListener('change', () => {
  currentSort = sortSelect.value;
  renderTodos();
});

clearCompletedBtn.addEventListener('click', () => {
  const count = todos.filter(t => t.completed).length;
  if (count > 0 && confirm(`完了済みのタスク（${count}件）をすべて削除しますか？`)) {
    todos = todos.filter(t => !t.completed);
    saveTodos();
  }
});

function saveTodos() {
  localStorage.setItem(TODO_KEY, JSON.stringify(todos));
  renderTodos();
}

function isOverdue(dueDate, completed) {
  if (!dueDate || completed) return false;
  const today = new Date().toISOString().split('T')[0];
  return dueDate < today;
}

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
      saveTodos();
    } else {
      renderTodos();
    }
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
  todoList.replaceChildren();

  const remainingCount = todos.filter(t => !t.completed).length;
  const completedCount = todos.length - remainingCount;
  taskCount.textContent = `残り ${remainingCount}件 / 全 ${todos.length}件`;
  if (navTodoBadge) {
    navTodoBadge.textContent = String(remainingCount);
  }
  clearCompletedBtn.hidden = completedCount === 0;

  let displayTodos = todos.filter((todo) => {
    if (currentFilter === 'active') return !todo.completed;
    if (currentFilter === 'completed') return todo.completed;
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
      saveTodos();
    });

    const priorityKey = todo.priority || 'medium';
    const badge = document.createElement('span');
    badge.className = `priority-badge priority-${priorityKey}`;
    badge.textContent = PRIORITY_LABELS[priorityKey];

    const content = document.createElement('div');
    content.className = 'todo-content';

    const text = document.createElement('span');
    text.className = 'todo-text';
    text.textContent = todo.text;
    text.addEventListener('dblclick', () => startEditing(todo, content, text));
    content.append(text);

    if (todo.dueDate) {
      const due = document.createElement('span');
      const overdue = isOverdue(todo.dueDate, todo.completed);
      due.className = 'todo-due' + (overdue ? ' overdue' : '');
      due.textContent = `期限: ${todo.dueDate}${overdue ? '（期限切れ）' : ''}`;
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
        saveTodos();
      }
    });

    actions.append(editButton, deleteButton);
    item.append(check, badge, content, actions);
    todoList.append(item);
  }

  emptyMessage.hidden = displayTodos.length > 0;
}

// =========================================================
// タブ2：テスト範囲表アップロード＆表示
// =========================================================
const SCOPE_KEY = 'class-todo-scopes-v1';
const scopeForm = document.getElementById('scope-form');
const scopeTitleInput = document.getElementById('scope-title');
const scopeFileInput = document.getElementById('scope-file');
const scopeSelect = document.getElementById('scope-select');
const scopeViewer = document.getElementById('scope-viewer');

let scopes = loadData(SCOPE_KEY, []);
let selectedScopeId = scopes.length > 0 ? scopes[0].id : '';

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
        resolve(canvas.toDataURL('image/jpeg', 0.8));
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

  try {
    let dataUrl = '';
    const isPdf = file.type === 'application/pdf';

    if (isPdf) {
      if (file.size > 2 * 1024 * 1024) {
        alert('PDFファイルは2MB以下のものを選択してください。');
        return;
      }
      dataUrl = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.readAsDataURL(file);
      });
    } else {
      dataUrl = await compressImage(file);
    }

    const newScope = {
      id: crypto.randomUUID(),
      title,
      type: isPdf ? 'pdf' : 'image',
      dataUrl
    };

    scopes.unshift(newScope);
    selectedScopeId = newScope.id;
    localStorage.setItem(SCOPE_KEY, JSON.stringify(scopes));

    scopeTitleInput.value = '';
    scopeFileInput.value = '';
    renderScopes();
  } catch {
    alert('ファイルの保存容量がいっぱいか、読み込みに失敗しました。不要な範囲表を削除してください。');
  }
});

scopeSelect.addEventListener('change', () => {
  selectedScopeId = scopeSelect.value;
  renderScopes();
});

function renderScopes() {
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
  delBtn.addEventListener('click', () => {
    if (confirm(`「${current.title}」を削除しますか？`)) {
      scopes = scopes.filter(s => s.id !== current.id);
      selectedScopeId = scopes.length > 0 ? scopes[0].id : '';
      localStorage.setItem(SCOPE_KEY, JSON.stringify(scopes));
      renderScopes();
    }
  });

  header.append(titleEl, delBtn);
  scopeViewer.append(header);

  if (current.type === 'pdf') {
    const iframe = document.createElement('iframe');
    iframe.className = 'scope-pdf';
    iframe.src = current.dataUrl;
    iframe.title = current.title;
    scopeViewer.append(iframe);
  } else {
    const img = document.createElement('img');
    img.className = 'scope-image';
    img.src = current.dataUrl;
    img.alt = current.title;
    scopeViewer.append(img);
  }
}

// =========================================================
// タブ3：直接編集できる成績シート＆全体/教科別グラフ
// =========================================================
const EXAM_KEY = 'class-todo-exams-v3';
const DEFAULT_SUBJECTS = [
  '現国',
  '言文',
  '数学',
  '物理',
  '生物',
  '化学',
  '歴史',
  '地理',
  '公共',
  'EC',
  '論表',
  '情報',
  '保健',
  '家庭'
];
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

let exams = loadData(EXAM_KEY, null);
if (!Array.isArray(exams) || exams.length === 0) {
  exams = [createDefaultExam('1学期 中間テスト')];
  localStorage.setItem(EXAM_KEY, JSON.stringify(exams));
}

let activeExamId = exams[0].id;
let selectedSubject = 'ALL'; // 'ALL'（全体） or 教科名
let chartMode = 'score'; // 'score' | 'deviation'
let chartInstance = null;

renderGradesAll();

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

function saveExams() {
  localStorage.setItem(EXAM_KEY, JSON.stringify(exams));
}

// 新しいテストを追加
addExamBtn.addEventListener('click', () => {
  const newName = `第${exams.length + 1}回 テスト`;
  const newExam = createDefaultExam(newName);
  exams.push(newExam);
  activeExamId = newExam.id;
  saveExams();
  renderGradesAll();
  currentExamNameInput.focus();
  currentExamNameInput.select();
});

// テスト名の直接編集
currentExamNameInput.addEventListener('input', () => {
  const exam = exams.find(e => e.id === activeExamId);
  if (!exam) return;
  exam.name = currentExamNameInput.value;
  saveExams();
  renderExamTabs();
  renderChart();
});

// テストの削除
deleteExamBtn.addEventListener('click', () => {
  if (exams.length <= 1) {
    alert('最後の1件のテストシートは削除できません。内容を書き換えて使ってください。');
    return;
  }
  const exam = exams.find(e => e.id === activeExamId);
  if (exam && confirm(`「${exam.name || '無題のテスト'}」のシートを削除しますか？`)) {
    exams = exams.filter(e => e.id !== activeExamId);
    activeExamId = exams[exams.length - 1].id;
    saveExams();
    renderGradesAll();
  }
});

// 教科行の追加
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
  saveExams();
  renderSheet();
  const lastSubjectInput = sheetTbody.querySelector('tr:last-child .cell-subject');
  if (lastSubjectInput) lastSubjectInput.focus();
});

// グラフモード切り替え（点数 / 偏差値）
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
  currentExamNameInput.value = exam.name;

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

    // セルのリアルタイム自動保存＆グラフ即時更新
    const subjectEl = tr.querySelector('.cell-subject');
    const scoreEl = tr.querySelector('.cell-score');
    const avgEl = tr.querySelector('.cell-avg');
    const devEl = tr.querySelector('.cell-dev');
    const rankEl = tr.querySelector('.cell-rank');

    subjectEl.addEventListener('input', () => {
      row.subject = subjectEl.value;
      saveExams();
      renderSubjectFilterBar();
      renderChart();
    });

    scoreEl.addEventListener('input', () => {
      row.score = scoreEl.value;
      saveExams();
      renderSheetSummary(exam);
      renderChart();
    });

    avgEl.addEventListener('input', () => {
      row.avg = avgEl.value;
      saveExams();
      renderSheetSummary(exam);
      renderChart();
    });

    devEl.addEventListener('input', () => {
      row.deviation = devEl.value;
      saveExams();
      renderSheetSummary(exam);
      renderChart();
    });

    rankEl.addEventListener('input', () => {
      row.rank = rankEl.value;
      saveExams();
    });

    tr.querySelector('.remove-row-btn').addEventListener('click', () => {
      if (exam.rows.length <= 1) return;
      exam.rows = exam.rows.filter(r => r.id !== row.id);
      saveExams();
      renderSheet();
      renderSubjectFilterBar();
      renderChart();
    });

    sheetTbody.append(tr);
  }

  renderSheetSummary(exam);
}

// 合計・平均の自動計算行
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

// 「全体」と「教科別」の切り替えチップ生成
function renderSubjectFilterBar() {
  subjectFilterBar.replaceChildren();

  const allSubjects = new Set();
  for (const exam of exams) {
    for (const r of exam.rows) {
      if (r.subject.trim()) allSubjects.add(r.subject.trim());
    }
  }

  const options = ['ALL', ...allSubjects];
  if (!options.includes(selectedSubject)) {
    selectedSubject = 'ALL';
  }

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

// 全体 or 教科別 グラフ描画
function renderChart() {
  if (typeof Chart === 'undefined') return;
  const ctx = document.getElementById('grade-chart').getContext('2d');
  if (chartInstance) chartInstance.destroy();

  const labels = exams.map(e => e.name.trim() || '無題');

  if (selectedSubject === 'ALL') {
    // 全体の推移グラフ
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
    // 教科別の推移グラフ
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