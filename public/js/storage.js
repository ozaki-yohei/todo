import { sanitizeTodos } from './todo.js';

export const STORAGE_KEY = 'todo-app:v1';

function getDefaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    // サイトデータがブロックされていると、参照しただけで例外になるブラウザがある
    return null;
  }
}

/**
 * TODO を Web Storage に読み書きする。失敗しても例外は投げない。
 * @param {{ storage?: Storage | null, key?: string }} [options]
 */
export function createStore({ storage = getDefaultStorage(), key = STORAGE_KEY } = {}) {
  return {
    key,
    available: storage != null,

    /** @returns {import('./todo.js').Todo[]} */
    load() {
      if (!storage) return [];
      try {
        const raw = storage.getItem(key);
        return raw ? sanitizeTodos(JSON.parse(raw)) : [];
      } catch {
        return [];
      }
    },

    /** @returns {boolean} 保存できたかどうか（容量超過などで失敗すると false） */
    save(todos) {
      if (!storage) return false;
      try {
        storage.setItem(key, JSON.stringify(todos));
        return true;
      } catch {
        return false;
      }
    },
  };
}
