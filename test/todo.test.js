import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_TITLE_LENGTH,
  addTodo,
  clearCompleted,
  createId,
  diffRemoved,
  filterTodos,
  normalizeTitle,
  parseFilter,
  removeTodo,
  renameTodo,
  restoreTodos,
  sanitizeTodos,
  setAllCompleted,
  summarize,
  toggleTodo,
} from '../public/js/todo.js';

const todo = (id, title, completed = false) => ({ id, title, completed, createdAt: 0 });

const sample = () => [todo('a', '牛乳を買う'), todo('b', '資料を作る', true), todo('c', '散歩')];

describe('normalizeTitle', () => {
  it('前後の空白と全角スペースを取り除く', () => {
    assert.equal(normalizeTitle('  　牛乳を買う 　 '), '牛乳を買う');
  });

  it('長すぎるタイトルをコードポイント単位で切り詰める', () => {
    const title = normalizeTitle('😀'.repeat(MAX_TITLE_LENGTH + 10));
    assert.equal(Array.from(title).length, MAX_TITLE_LENGTH);
    assert.equal(title, '😀'.repeat(MAX_TITLE_LENGTH));
  });

  it('null や undefined を空文字として扱う', () => {
    assert.equal(normalizeTitle(undefined), '');
    assert.equal(normalizeTitle(null), '');
  });
});

describe('createId', () => {
  it('重複しない id を作る', () => {
    const ids = new Set(Array.from({ length: 1000 }, createId));
    assert.equal(ids.size, 1000);
  });
});

describe('addTodo', () => {
  it('末尾に未完了のタスクを追加する', () => {
    const before = sample();
    const after = addTodo(before, ' 本を読む ', { id: 'x', now: 123 });
    assert.deepEqual(after.at(-1), { id: 'x', title: '本を読む', completed: false, createdAt: 123 });
    assert.equal(after.length, 4);
    assert.equal(before.length, 3, '元の配列は変更しない');
  });

  it('空白だけのタイトルは追加せず、同じ配列を返す', () => {
    const before = sample();
    assert.equal(addTodo(before, ''), before);
    assert.equal(addTodo(before, ' 　 '), before);
  });
});

describe('toggleTodo', () => {
  it('指定したタスクだけ完了状態を反転する', () => {
    const after = toggleTodo(sample(), 'a');
    assert.deepEqual(
      after.map((t) => t.completed),
      [true, true, false],
    );
  });

  it('存在しない id なら同じ配列を返す', () => {
    const before = sample();
    assert.equal(toggleTodo(before, 'zzz'), before);
  });
});

describe('setAllCompleted', () => {
  it('すべて完了／すべて未完了にする', () => {
    assert.ok(setAllCompleted(sample(), true).every((t) => t.completed));
    assert.ok(setAllCompleted(sample(), false).every((t) => !t.completed));
  });

  it('すでにその状態なら同じ配列を返す', () => {
    const allDone = setAllCompleted(sample(), true);
    assert.equal(setAllCompleted(allDone, true), allDone);
  });
});

describe('renameTodo', () => {
  it('タイトルを変更する', () => {
    const after = renameTodo(sample(), 'c', ' 夜に散歩 ');
    assert.equal(after[2].title, '夜に散歩');
  });

  it('空にするとタスクを削除する', () => {
    const after = renameTodo(sample(), 'c', '   ');
    assert.deepEqual(
      after.map((t) => t.id),
      ['a', 'b'],
    );
  });

  it('タイトルが変わらなければ同じ配列を返す', () => {
    const before = sample();
    assert.equal(renameTodo(before, 'a', ' 牛乳を買う'), before);
  });
});

describe('removeTodo / clearCompleted', () => {
  it('指定したタスクを削除する', () => {
    assert.deepEqual(
      removeTodo(sample(), 'b').map((t) => t.id),
      ['a', 'c'],
    );
  });

  it('完了済みのタスクだけを削除する', () => {
    assert.deepEqual(
      clearCompleted(sample()).map((t) => t.id),
      ['a', 'c'],
    );
  });

  it('対象がなければ同じ配列を返す', () => {
    const before = sample();
    assert.equal(removeTodo(before, 'zzz'), before);
    const noneDone = setAllCompleted(before, false);
    assert.equal(clearCompleted(noneDone), noneDone);
  });
});

describe('filterTodos / summarize / parseFilter', () => {
  it('フィルタで絞り込む', () => {
    const todos = sample();
    assert.equal(filterTodos(todos, 'all'), todos);
    assert.deepEqual(
      filterTodos(todos, 'active').map((t) => t.id),
      ['a', 'c'],
    );
    assert.deepEqual(
      filterTodos(todos, 'completed').map((t) => t.id),
      ['b'],
    );
  });

  it('件数を数える', () => {
    assert.deepEqual(summarize(sample()), { total: 3, completed: 1, active: 2 });
    assert.deepEqual(summarize([]), { total: 0, completed: 0, active: 0 });
  });

  it('URL のハッシュからフィルタを決める', () => {
    assert.equal(parseFilter(''), 'all');
    assert.equal(parseFilter('#/'), 'all');
    assert.equal(parseFilter('#/active'), 'active');
    assert.equal(parseFilter('#/completed'), 'completed');
    assert.equal(parseFilter('#/unknown'), 'all');
  });
});

describe('diffRemoved / restoreTodos', () => {
  it('削除したタスクを元の位置に戻す', () => {
    const before = [todo('a', 'A'), todo('b', 'B', true), todo('c', 'C'), todo('d', 'D', true)];
    const after = clearCompleted(before);
    const removed = diffRemoved(before, after);
    assert.deepEqual(
      removed.map(({ todo: t, index }) => [t.id, index]),
      [
        ['b', 1],
        ['d', 3],
      ],
    );
    assert.deepEqual(restoreTodos(after, removed), before);
  });

  it('削除後に追加されたタスクがあっても元に戻せる', () => {
    const before = sample();
    const removed = diffRemoved(before, removeTodo(before, 'b'));
    const withNew = addTodo(removeTodo(before, 'b'), '新しいタスク', { id: 'n' });
    assert.deepEqual(
      restoreTodos(withNew, removed).map((t) => t.id),
      ['a', 'b', 'c', 'n'],
    );
  });

  it('すでに存在するタスクは重複させない', () => {
    const todos = sample();
    const removed = [{ todo: todos[0], index: 0 }];
    assert.equal(restoreTodos(todos, removed), todos);
  });
});

describe('sanitizeTodos', () => {
  it('配列以外は空配列にする', () => {
    assert.deepEqual(sanitizeTodos(null), []);
    assert.deepEqual(sanitizeTodos({ todos: [] }), []);
    assert.deepEqual(sanitizeTodos('[]'), []);
  });

  it('不正な要素や重複した id を取り除き、値を整える', () => {
    const result = sanitizeTodos([
      { id: 'a', title: ' A ', completed: true, createdAt: 5 },
      { id: 'a', title: '重複', completed: false },
      { id: 'b', title: '   ' },
      { id: 'c', title: 42 },
      { title: 'id なし' },
      null,
      { id: 'd', title: 'D', completed: 'yes', createdAt: 'x' },
    ]);
    assert.deepEqual(result, [
      { id: 'a', title: 'A', completed: true, createdAt: 5 },
      { id: 'd', title: 'D', completed: false, createdAt: 0 },
    ]);
  });
});
