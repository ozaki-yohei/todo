import {
  addTodo,
  clearCompleted,
  diffRemoved,
  filterTodos,
  parseFilter,
  removeTodo,
  renameTodo,
  restoreTodos,
  setAllCompleted,
  summarize,
  toggleTodo,
} from './todo.js';
import { createStore } from './storage.js';

const UNDO_TIMEOUT_MS = 6000;

const $ = (selector) => document.querySelector(selector);

const els = {
  form: $('#new-todo-form'),
  input: $('#new-todo'),
  today: $('#today'),
  progress: $('#progress'),
  progressLabel: $('#progress-label'),
  progressTrack: $('#progress-track'),
  progressBar: $('#progress-bar'),
  storageWarning: $('#storage-warning'),
  toolbar: $('#toolbar'),
  toggleAll: $('#toggle-all'),
  list: $('#todo-list'),
  empty: $('#empty'),
  footer: $('#footer'),
  count: $('#count'),
  filterLinks: [...document.querySelectorAll('[data-filter]')],
  clearCompleted: $('#clear-completed'),
  hint: $('#hint'),
  toast: $('#toast'),
  toastMessage: $('#toast-message'),
  toastUndo: $('#toast-undo'),
  announcer: $('#announcer'),
  template: $('#todo-item-template'),
};

const store = createStore();

const state = {
  todos: store.load(),
  filter: parseFilter(location.hash),
  /** 編集中のタスクの id */
  editingId: null,
};

const undo = { removed: null, timer: 0, hovered: false, focused: false };

// ---------------------------------------------------------------------------
// 状態の更新
// ---------------------------------------------------------------------------

/** タスク一覧を差し替えて保存・再描画する。変更がなければ何もせず false を返す。 */
function setTodos(nextTodos) {
  if (nextTodos === state.todos) return false;
  state.todos = nextTodos;
  if (state.editingId && !state.todos.some((todo) => todo.id === state.editingId)) {
    state.editingId = null;
  }
  els.storageWarning.hidden = store.save(state.todos);
  render();
  return true;
}

function removeWithUndo(nextTodos, message) {
  const removed = diffRemoved(state.todos, nextTodos);
  if (!setTodos(nextTodos) || removed.length === 0) return;
  showUndo(message, removed);
  announce(message);
}

function startEdit(id) {
  const todo = state.todos.find((item) => item.id === id);
  if (!todo) return;
  state.editingId = id;
  render();
  const input = itemElement(id)?.querySelector('.edit-input');
  if (!input) return;
  input.value = todo.title;
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}

/**
 * @param {string} id
 * @param {{ save: boolean, restoreFocus?: boolean }} options
 */
function finishEdit(id, { save, restoreFocus = false }) {
  // Enter で確定した直後の blur などで二重に呼ばれても、一度だけ処理する
  if (state.editingId !== id) return;
  const before = state.todos.find((todo) => todo.id === id);
  const value = itemElement(id)?.querySelector('.edit-input')?.value ?? '';
  state.editingId = null;
  if (!before) {
    render();
    return;
  }

  const next = save ? renameTodo(state.todos, id, value) : state.todos;
  if (next.length < state.todos.length) {
    removeWithUndo(next, `「${before.title}」を削除しました`);
  } else if (!setTodos(next)) {
    render();
  }

  if (restoreFocus) itemElement(id)?.querySelector('.edit-button')?.focus();
}

// ---------------------------------------------------------------------------
// 描画
// ---------------------------------------------------------------------------

function itemElement(id) {
  return els.list.querySelector(`[data-id="${CSS.escape(id)}"]`);
}

function itemId(node) {
  return node.closest('.todo-item')?.dataset.id;
}

function render() {
  const { total, completed, active } = summarize(state.todos);
  const visible = filterTodos(state.todos, state.filter);
  const hasTodos = total > 0;

  renderList(visible);

  els.toolbar.hidden = !hasTodos;
  els.footer.hidden = !hasTodos;
  els.progress.hidden = !hasTodos;
  els.hint.hidden = !hasTodos;
  els.toggleAll.checked = hasTodos && active === 0;

  const percent = hasTodos ? Math.round((completed / total) * 100) : 0;
  els.progressLabel.textContent = `${completed} / ${total} 件完了`;
  els.progressBar.style.width = `${percent}%`;
  els.progressTrack.setAttribute('aria-valuenow', String(percent));
  els.progressTrack.setAttribute('aria-valuetext', `${total} 件中 ${completed} 件完了`);

  els.count.textContent = `残り ${active} 件`;
  els.clearCompleted.hidden = completed === 0;

  for (const link of els.filterLinks) {
    if (link.dataset.filter === state.filter) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }

  els.empty.hidden = visible.length > 0;
  els.empty.textContent = emptyMessage(total);
}

function emptyMessage(total) {
  if (total === 0) return 'タスクはまだありません。上の入力欄から追加しましょう。';
  if (state.filter === 'active') return '未完了のタスクはありません。おつかれさまでした！';
  if (state.filter === 'completed') return '完了したタスクはまだありません。';
  return '';
}

/**
 * 既存の要素を使い回しながら一覧を更新する。
 * 要素を作り直さないので、キーボードで操作中のフォーカスが失われない。
 */
function renderList(visible) {
  const focusedItem = document.activeElement?.closest?.('.todo-item') ?? null;
  const focusedIndex = focusedItem ? [...els.list.children].indexOf(focusedItem) : -1;

  const visibleIds = new Set(visible.map((todo) => todo.id));
  const existing = new Map();
  for (const li of [...els.list.children]) {
    if (visibleIds.has(li.dataset.id)) existing.set(li.dataset.id, li);
    else li.remove();
  }

  visible.forEach((todo, index) => {
    const li = existing.get(todo.id) ?? createItem(todo.id);
    updateItem(li, todo);
    const current = els.list.children[index];
    if (current !== li) els.list.insertBefore(li, current ?? null);
  });

  // フォーカスしていたタスクが消えたら、同じ位置のタスク（なければ入力欄）へ移す
  if (focusedItem && !focusedItem.isConnected) {
    const items = els.list.children;
    const neighbor = items[Math.min(focusedIndex, items.length - 1)];
    (neighbor?.querySelector('.toggle') ?? els.input).focus();
  }
}

function createItem(id) {
  const li = els.template.content.firstElementChild.cloneNode(true);
  li.dataset.id = id;
  return li;
}

function updateItem(li, todo) {
  const editing = state.editingId === todo.id;
  li.classList.toggle('completed', todo.completed);
  li.classList.toggle('editing', editing);

  const toggle = li.querySelector('.toggle');
  toggle.checked = todo.completed;
  toggle.setAttribute('aria-label', todo.title);

  const title = li.querySelector('.title');
  if (title.textContent !== todo.title) title.textContent = todo.title;

  li.querySelector('.edit-button').setAttribute('aria-label', `「${todo.title}」を編集`);
  li.querySelector('.delete-button').setAttribute('aria-label', `「${todo.title}」を削除`);
  li.querySelector('.view').hidden = editing;
  li.querySelector('.edit-input').hidden = !editing;
}

/** スクリーンリーダーに操作結果を読み上げてもらう */
function announce(message) {
  els.announcer.textContent = '';
  setTimeout(() => {
    els.announcer.textContent = message;
  }, 50);
}

// ---------------------------------------------------------------------------
// 「元に戻す」トースト
// ---------------------------------------------------------------------------

function showUndo(message, removed) {
  undo.removed = removed;
  els.toastMessage.textContent = message;
  els.toast.hidden = false;
  restartUndoTimer();
}

function restartUndoTimer() {
  clearTimeout(undo.timer);
  // マウスを乗せている間やフォーカス中は消さない
  if (!undo.removed || undo.hovered || undo.focused) return;
  undo.timer = setTimeout(hideUndo, UNDO_TIMEOUT_MS);
}

function hideUndo() {
  clearTimeout(undo.timer);
  undo.removed = null;
  undo.hovered = false;
  undo.focused = false;
  if (els.toast.hidden) return;
  const hadFocus = els.toast.contains(document.activeElement);
  els.toast.hidden = true;
  if (hadFocus) els.input.focus();
}

function undoRemoval() {
  const { removed } = undo;
  if (!removed) return;
  hideUndo();
  setTodos(restoreTodos(state.todos, removed));
  const restored = itemElement(removed[0].todo.id);
  (restored?.querySelector('.toggle') ?? els.input).focus();
  announce(
    removed.length === 1
      ? `「${removed[0].todo.title}」を元に戻しました`
      : `${removed.length} 件のタスクを元に戻しました`,
  );
}

// ---------------------------------------------------------------------------
// イベント
// ---------------------------------------------------------------------------

/** 日本語入力の変換確定中のキー操作かどうか（Safari は isComposing が false のことがある） */
function isComposing(event) {
  return event.isComposing || event.keyCode === 229;
}

els.form.addEventListener('submit', (event) => {
  event.preventDefault();
  const next = addTodo(state.todos, els.input.value);
  els.input.value = '';
  if (next === state.todos) return;
  // 「完了済み」表示のままだと追加したタスクが見えないので「すべて」に切り替える
  if (state.filter === 'completed') {
    state.filter = 'all';
    location.hash = '#/';
  }
  setTodos(next);
  announce(`「${next.at(-1).title}」を追加しました`);
});

els.input.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !isComposing(event)) els.input.value = '';
});

els.toggleAll.addEventListener('change', () => {
  setTodos(setAllCompleted(state.todos, els.toggleAll.checked));
});

els.list.addEventListener('change', (event) => {
  if (event.target.matches('.toggle')) setTodos(toggleTodo(state.todos, itemId(event.target)));
});

els.list.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const id = itemId(button);
  if (button.matches('.edit-button')) {
    startEdit(id);
  } else if (button.matches('.delete-button')) {
    const todo = state.todos.find((item) => item.id === id);
    if (todo) removeWithUndo(removeTodo(state.todos, id), `「${todo.title}」を削除しました`);
  }
});

els.list.addEventListener('dblclick', (event) => {
  if (event.target.closest('.title')) startEdit(itemId(event.target));
});

els.list.addEventListener('keydown', (event) => {
  if (!event.target.matches('.edit-input') || isComposing(event)) return;
  if (event.key === 'Enter') {
    event.preventDefault();
    finishEdit(itemId(event.target), { save: true, restoreFocus: true });
  } else if (event.key === 'Escape') {
    event.preventDefault();
    finishEdit(itemId(event.target), { save: false, restoreFocus: true });
  }
});

// 編集欄からフォーカスが外れたら保存する（blur はバブリングしないので focusout を使う）
els.list.addEventListener('focusout', (event) => {
  if (event.target.matches('.edit-input')) finishEdit(itemId(event.target), { save: true });
});

els.clearCompleted.addEventListener('click', () => {
  const { completed } = summarize(state.todos);
  removeWithUndo(clearCompleted(state.todos), `完了済みの ${completed} 件を削除しました`);
  // ボタン自体が非表示になるので、フォーカスを入力欄へ移す
  els.input.focus();
});

els.toastUndo.addEventListener('click', undoRemoval);
els.toast.addEventListener('pointerenter', () => {
  undo.hovered = true;
  restartUndoTimer();
});
els.toast.addEventListener('pointerleave', () => {
  undo.hovered = false;
  restartUndoTimer();
});
els.toast.addEventListener('focusin', () => {
  undo.focused = true;
  restartUndoTimer();
});
els.toast.addEventListener('focusout', () => {
  undo.focused = false;
  restartUndoTimer();
});

window.addEventListener('hashchange', () => {
  state.filter = parseFilter(location.hash);
  render();
});

// 別のタブで変更されたら読み込み直す
window.addEventListener('storage', (event) => {
  if (event.key !== null && event.key !== store.key) return;
  state.todos = store.load();
  if (state.editingId && !state.todos.some((todo) => todo.id === state.editingId)) {
    state.editingId = null;
  }
  render();
});

// ---------------------------------------------------------------------------
// 初期化
// ---------------------------------------------------------------------------

const now = new Date();
els.today.dateTime = [
  now.getFullYear(),
  String(now.getMonth() + 1).padStart(2, '0'),
  String(now.getDate()).padStart(2, '0'),
].join('-');
els.today.textContent = new Intl.DateTimeFormat('ja-JP', {
  month: 'long',
  day: 'numeric',
  weekday: 'short',
}).format(now);
els.storageWarning.hidden = store.available;
render();
