/**
 * TODO リストの状態を扱う純粋関数群。
 *
 * - DOM や localStorage に依存しないため、Node.js からそのままテストできる。
 * - どの関数も引数の配列を書き換えず、新しい配列を返す。
 *   変更がないときは受け取った配列をそのまま返すので、`===` で変更の有無を判定できる。
 */

/** @typedef {{ id: string, title: string, completed: boolean, createdAt: number }} Todo */
/** @typedef {'all' | 'active' | 'completed'} Filter */
/** @typedef {{ todo: Todo, index: number }} RemovedTodo */

export const FILTERS = Object.freeze(['all', 'active', 'completed']);
export const MAX_TITLE_LENGTH = 200;

/** 前後の空白（全角スペースを含む）を除き、長すぎるタイトルを切り詰める。 */
export function normalizeTitle(title) {
  const trimmed = String(title ?? '').trim();
  // 絵文字などのサロゲートペアを途中で切らないよう、コードポイント単位で数える
  return Array.from(trimmed).slice(0, MAX_TITLE_LENGTH).join('').trim();
}

export function createId() {
  const { crypto } = globalThis;
  // randomUUID は安全なコンテキスト（https / localhost）でしか使えないため代替を用意する
  if (crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * @param {Todo[]} todos
 * @param {string} title
 * @param {{ id?: string, now?: number }} [options]
 * @returns {Todo[]}
 */
export function addTodo(todos, title, { id = createId(), now = Date.now() } = {}) {
  const normalized = normalizeTitle(title);
  if (!normalized) return todos;
  return [...todos, { id, title: normalized, completed: false, createdAt: now }];
}

function updateById(todos, id, update) {
  const index = todos.findIndex((todo) => todo.id === id);
  if (index === -1) return todos;
  const updated = update(todos[index]);
  if (updated === todos[index]) return todos;
  const next = [...todos];
  next[index] = updated;
  return next;
}

export function toggleTodo(todos, id) {
  return updateById(todos, id, (todo) => ({ ...todo, completed: !todo.completed }));
}

export function setAllCompleted(todos, completed) {
  if (todos.every((todo) => todo.completed === completed)) return todos;
  return todos.map((todo) => (todo.completed === completed ? todo : { ...todo, completed }));
}

/** タイトルを変更する。空にした場合はそのタスクを削除する。 */
export function renameTodo(todos, id, title) {
  const normalized = normalizeTitle(title);
  if (!normalized) return removeTodo(todos, id);
  return updateById(todos, id, (todo) =>
    todo.title === normalized ? todo : { ...todo, title: normalized },
  );
}

export function removeTodo(todos, id) {
  if (!todos.some((todo) => todo.id === id)) return todos;
  return todos.filter((todo) => todo.id !== id);
}

export function clearCompleted(todos) {
  if (!todos.some((todo) => todo.completed)) return todos;
  return todos.filter((todo) => !todo.completed);
}

/** @param {Filter} filter */
export function filterTodos(todos, filter) {
  switch (filter) {
    case 'active':
      return todos.filter((todo) => !todo.completed);
    case 'completed':
      return todos.filter((todo) => todo.completed);
    default:
      return todos;
  }
}

export function summarize(todos) {
  const completed = todos.filter((todo) => todo.completed).length;
  return { total: todos.length, completed, active: todos.length - completed };
}

/** URL のハッシュ（`#/active` など）を表示フィルタに変換する。 */
export function parseFilter(hash) {
  const name = String(hash ?? '').replace(/^#\/?/, '');
  return FILTERS.includes(name) ? name : 'all';
}

/**
 * `before` にあって `after` にないタスクを、元の位置と一緒に返す（「元に戻す」用）。
 * @returns {RemovedTodo[]}
 */
export function diffRemoved(before, after) {
  const remaining = new Set(after.map((todo) => todo.id));
  const removed = [];
  before.forEach((todo, index) => {
    if (!remaining.has(todo.id)) removed.push({ todo, index });
  });
  return removed;
}

/**
 * diffRemoved で得たタスクを元の位置に戻す。すでに存在するタスクは重複させない。
 * @param {Todo[]} todos
 * @param {RemovedTodo[]} removed
 */
export function restoreTodos(todos, removed) {
  const next = [...todos];
  const ids = new Set(next.map((todo) => todo.id));
  for (const { todo, index } of [...removed].sort((a, b) => a.index - b.index)) {
    if (ids.has(todo.id)) continue;
    next.splice(Math.min(index, next.length), 0, todo);
    ids.add(todo.id);
  }
  return next.length === todos.length ? todos : next;
}

/** 保存データなど信頼できない値を、正しい形の Todo 配列に整える。 */
export function sanitizeTodos(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const todos = [];
  for (const item of value) {
    if (!item || typeof item.id !== 'string' || !item.id || seen.has(item.id)) continue;
    if (typeof item.title !== 'string') continue;
    const title = normalizeTitle(item.title);
    if (!title) continue;
    seen.add(item.id);
    todos.push({
      id: item.id,
      title,
      completed: item.completed === true,
      createdAt: Number.isFinite(item.createdAt) ? item.createdAt : 0,
    });
  }
  return todos;
}
