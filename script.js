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
      const isTarget = panel.id === `tab-${target}`;
      panel.classList.toggle('active', isTarget);
    });

    if (target === 'grades') {
      renderGrades();
    }
  });
});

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

let todos = loadData(TODO_KEY);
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

function loadData(key) {
  try {
    const stored = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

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

let scopes = loadData(SCOPE_KEY);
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
// タブ3：成績の推移・グラフ表示
// =========================================================
const GRADE_KEY = 'class-todo-grades-v1';
const gradeForm = document.getElementById('grade-form');
const gradeExamInput = document.getElementById('grade-exam');
const gradeSubjectInput = document.getElementById('grade-subject');
const gradeScoreInput = document.getElementById('grade-score');
const gradeAvgInput = document.getElementById('grade-avg');
const gradeDevInput = document.getElementById('grade-deviation');
const gradeRankInput = document.getElementById('grade-rank');

const subjectFilterBar = document.getElementById('subject-filter-bar');
const chartContainer = document.getElementById('chart-container');
const gradeTable = document.getElementById('grade-table');
const gradeTbody = document.getElementById('grade-tbody');
const gradeEmpty = document.getElementById('grade-empty');

let grades = loadData(GRADE_KEY);
let selectedSubject = 'ALL';
let chartInstance = null;

renderGrades();

gradeForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const exam = gradeExamInput.value.trim();
  const subject = gradeSubjectInput.value.trim();
  const score = Number(gradeScoreInput.value);
  if (!exam || !subject || Number.isNaN(score)) return;

  grades.push({
    id: crypto.randomUUID(),
    exam,
    subject,
    score,
    avg: gradeAvgInput.value !== '' ? Number(gradeAvgInput.value) : null,
    deviation: gradeDevInput.value !== '' ? Number(gradeDevInput.value) : null,
    rank: gradeRankInput.value !== '' ? Number(gradeRankInput.value) : null
  });

  localStorage.setItem(GRADE_KEY, JSON.stringify(grades));

  gradeSubjectInput.value = '';
  gradeScoreInput.value = '';
  gradeAvgInput.value = '';
  gradeDevInput.value = '';
  gradeRankInput.value = '';
  selectedSubject = subject;
  renderGrades();
  gradeSubjectInput.focus();
});

function renderGrades() {
  subjectFilterBar.replaceChildren();
  gradeTbody.replaceChildren();

  if (grades.length === 0) {
    chartContainer.hidden = true;
    gradeTable.hidden = true;
    gradeEmpty.hidden = false;
    return;
  }

  gradeEmpty.hidden = true;
  gradeTable.hidden = false;

  const subjects = ['ALL', ...new Set(grades.map(g => g.subject))];
  if (!subjects.includes(selectedSubject)) selectedSubject = 'ALL';

  for (const subj of subjects) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'subject-chip' + (selectedSubject === subj ? ' active' : '');
    chip.textContent = subj === 'ALL' ? 'すべて' : subj;
    chip.addEventListener('click', () => {
      selectedSubject = subj;
      renderGrades();
    });
    subjectFilterBar.append(chip);
  }

  const filtered = selectedSubject === 'ALL'
    ? grades
    : grades.filter(g => g.subject === selectedSubject);

  for (const g of filtered) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${escapeHtml(g.exam)}</td>
      <td>${escapeHtml(g.subject)}</td>
      <td class="grade-score-cell">${g.score}点</td>
      <td>${g.avg !== null ? g.avg + '点' : '-'}</td>
      <td>${g.deviation !== null ? g.deviation : '-'}</td>
      <td>${g.rank !== null ? g.rank + '位' : '-'}</td>
      <td></td>
    `;

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'delete-button';
    delBtn.textContent = '削除';
    delBtn.addEventListener('click', () => {
      if (confirm(`「${g.exam}（${g.subject}）」の記録を削除しますか？`)) {
        grades = grades.filter(item => item.id !== g.id);
        localStorage.setItem(GRADE_KEY, JSON.stringify(grades));
        renderGrades();
      }
    });

    tr.lastElementChild.append(delBtn);
    gradeTbody.append(tr);
  }

  if (selectedSubject !== 'ALL' && filtered.length > 0 && typeof Chart !== 'undefined') {
    chartContainer.hidden = false;
    const labels = filtered.map(g => g.exam);
    const scores = filtered.map(g => g.score);
    const avgs = filtered.map(g => g.avg);

    if (chartInstance) chartInstance.destroy();
    const ctx = document.getElementById('grade-chart').getContext('2d');
    chartInstance = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: `${selectedSubject}の点数`,
            data: scores,
            borderColor: '#2563eb',
            backgroundColor: 'rgba(37, 99, 235, 0.1)',
            borderWidth: 3,
            tension: 0.2,
            fill: true
          },
          {
            label: '平均点',
            data: avgs,
            borderColor: '#9ca3af',
            borderDash: [5, 5],
            borderWidth: 2,
            tension: 0.2,
            fill: false
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: { beginAtZero: true, suggestedMax: 100 }
        }
      }
    });
  } else {
    chartContainer.hidden = true;
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}