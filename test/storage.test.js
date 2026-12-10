import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STORAGE_KEY, createStore } from '../public/js/storage.js';

/** localStorage と同じインターフェースを持つメモリ上のストレージ */
function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    data,
  };
}

const todos = [
  { id: 'a', title: '牛乳を買う', completed: false, createdAt: 1 },
  { id: 'b', title: '資料を作る', completed: true, createdAt: 2 },
];

describe('createStore', () => {
  it('保存したタスクを読み込める', () => {
    const storage = memoryStorage();
    const store = createStore({ storage });
    assert.equal(store.save(todos), true);
    assert.ok(storage.data.has(STORAGE_KEY));
    assert.deepEqual(createStore({ storage }).load(), todos);
  });

  it('何も保存されていなければ空配列を返す', () => {
    assert.deepEqual(createStore({ storage: memoryStorage() }).load(), []);
  });

  it('壊れたデータは無視して空配列を返す', () => {
    const storage = memoryStorage({ [STORAGE_KEY]: '{not json' });
    assert.deepEqual(createStore({ storage }).load(), []);
  });

  it('形の合わないデータは取り除いて読み込む', () => {
    const storage = memoryStorage({
      [STORAGE_KEY]: JSON.stringify([...todos, { id: 1 }, 'x']),
    });
    assert.deepEqual(createStore({ storage }).load(), todos);
  });

  it('容量超過などで保存に失敗したら false を返す', () => {
    const storage = memoryStorage();
    storage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    assert.equal(createStore({ storage }).save(todos), false);
  });

  it('ストレージが使えない環境でも例外を投げない', () => {
    const store = createStore({ storage: null });
    assert.equal(store.available, false);
    assert.deepEqual(store.load(), []);
    assert.equal(store.save(todos), false);
  });
});
