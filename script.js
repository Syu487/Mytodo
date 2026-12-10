// ToDoの追加・完了・編集・削除・優先度・ソート・絞り込み・一括削除
const STORAGE_KEY = 'class-todo-items-v1';
const form = document.getElementById('todo-form');
const input = document.getElementById('todo-input');
const priorityInput = document.getElementById('todo-priority');
const dateInput = document.getElementById('todo-date');
const list = document.getElementById('todo-list');
const emptyMessage = document.getElementById('empty-message');
const taskCount = document.getElementById('task-count');
const sortSelect = document.getElementById('sort-select');
const filterButtons = document.querySelectorAll('.filter-btn');
const clearCompletedBtn = document.getElementById('clear-completed-btn');

let todos = loadTodos();
let currentFilter = 'all'; // 'all' | 'active' | 'completed'
let currentSort = 'newest'; // 'newest' | 'due' | 'priority'

const PRIORITY_LABELS = { high: '高', medium: '中', low: '低' };
const PRIORITY_WEIGHT = { high: 3, medium: 2, low: 1 };

render();

// タスクの追加
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) return;

  todos.unshift({
    id: crypto.randomUUID(),
    text,
    priority: priorityInput.value || 'medium',
    dueDate: dateInput.value || '',
    completed: false
  });

  input.value = '';
  priorityInput.value = 'medium';
  dateInput.value = '';
  saveAndRender();
  input.focus();
});

// フィルター切り替え
filterButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    filterButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    render();
  });
});

// ソート切り替え
sortSelect.addEventListener('change', () => {
  currentSort = sortSelect.value;
  render();
});

// 完了済み一括削除
clearCompletedBtn.addEventListener('click', () => {
  const completedCount = todos.filter(t => t.completed).length;
  if (completedCount === 0) return;

  if (confirm(`完了済みのタスク（${completedCount}件）をすべて削除しますか？`)) {
    todos = todos.filter(t => !t.completed);
    saveAndRender();
  }
});

function loadTodos() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

function saveAndRender() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
  render();
}

function isOverdue(dueDate, completed) {
  if (!dueDate || completed) return false;
  const today = new Date().toISOString().split('T')[0];
  return dueDate < today;
}

// 編集モード開始処理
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
      saveAndRender();
    } else {
      render();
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

function render() {
  list.replaceChildren();

  // 件数表示と一括削除ボタンの表示制御
  const remainingCount = todos.filter(t => !t.completed).length;
  const completedCount = todos.length - remainingCount;
  taskCount.textContent = `残り ${remainingCount}件 / 全 ${todos.length}件`;
  clearCompletedBtn.hidden = completedCount === 0;

  // 1. フィルター適用
  let displayTodos = todos.filter((todo) => {
    if (currentFilter === 'active') return !todo.completed;
    if (currentFilter === 'completed') return todo.completed;
    return true;
  });

  // 2. ソート適用
  if (currentSort === 'due') {
    displayTodos = [...displayTodos].sort((a, b) => {
      if (!a.dueDate && !b.dueDate) return 0;
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate.localeCompare(b.dueDate);
    });
  } else if (currentSort === 'priority') {
    displayTodos = [...displayTodos].sort((a, b) => {
      const weightA = PRIORITY_WEIGHT[a.priority || 'medium'];
      const weightB = PRIORITY_WEIGHT[b.priority || 'medium'];
      return weightB - weightA;
    });
  }

  // 3. リスト描画
  for (const todo of displayTodos) {
    const item = document.createElement('li');
    item.className = 'todo-item' + (todo.completed ? ' completed' : '');

    // チェックボックス
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = Boolean(todo.completed);
    check.setAttribute('aria-label', todo.text + 'を完了にする');
    check.addEventListener('change', () => {
      todo.completed = check.checked;
      saveAndRender();
    });

    // 優先度バッジ
    const priorityKey = todo.priority || 'medium';
    const badge = document.createElement('span');
    badge.className = `priority-badge priority-${priorityKey}`;
    badge.textContent = PRIORITY_LABELS[priorityKey];

    // コンテンツ（テキスト＋期限）
    const content = document.createElement('div');
    content.className = 'todo-content';

    const text = document.createElement('span');
    text.className = 'todo-text';
    text.textContent = todo.text;
    text.title = 'ダブルクリックで編集';
    text.addEventListener('dblclick', () => startEditing(todo, content, text));
    content.append(text);

    if (todo.dueDate) {
      const due = document.createElement('span');
      const overdue = isOverdue(todo.dueDate, todo.completed);
      due.className = 'todo-due' + (overdue ? ' overdue' : '');
      due.textContent = `期限: ${todo.dueDate}${overdue ? '（期限切れ）' : ''}`;
      content.append(due);
    }

    // 操作ボタン群（編集・削除）
    const actions = document.createElement('div');
    actions.className = 'item-actions';

    const editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.className = 'edit-button';
    editButton.textContent = '編集';
    editButton.setAttribute('aria-label', todo.text + 'を編集');
    editButton.addEventListener('click', () => startEditing(todo, content, text));

    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'delete-button';
    deleteButton.textContent = '削除';
    deleteButton.setAttribute('aria-label', todo.text + 'を削除');
    deleteButton.addEventListener('click', () => {
      if (confirm(`「${todo.text}」を削除しますか？`)) {
        todos = todos.filter(t => t.id !== todo.id);
        saveAndRender();
      }
    });

    actions.append(editButton, deleteButton);
    item.append(check, badge, content, actions);
    list.append(item);
  }

  emptyMessage.hidden = displayTodos.length > 0;
}