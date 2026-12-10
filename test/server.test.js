import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createStaticServer } from '../server.js';

const publicDir = fileURLToPath(new URL('../public', import.meta.url));

/** パスを正規化せずにそのまま送るための最小限の HTTP クライアント */
function get(port, path, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

describe('静的ファイルサーバー', () => {
  let server;
  let port;

  before(async () => {
    server = createStaticServer(publicDir);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = server.address().port;
  });

  after(() => new Promise((resolve) => server.close(resolve)));

  it('/ で index.html を返す', async () => {
    const res = await get(port, '/');
    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], /^text\/html/);
    assert.match(res.body, /<title>TODO<\/title>/);
  });

  it('JavaScript を正しい MIME タイプで返す', async () => {
    const res = await get(port, '/js/app.js');
    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], /^text\/javascript/);
  });

  it('存在しないファイルは 404', async () => {
    assert.equal((await get(port, '/nope.html')).status, 404);
    assert.equal((await get(port, '/js')).status, 404);
  });

  it('public/ の外のファイルは返さない', async () => {
    for (const path of ['/..%2fpackage.json', '/%2e%2e/server.js', '/js/..%2f..%2fpackage.json']) {
      const res = await get(port, path);
      assert.ok([403, 404].includes(res.status), `${path} -> ${res.status}`);
      assert.doesNotMatch(res.body, /"scripts"|createStaticServer/);
    }
  });

  it('不正なリクエストを拒否する', async () => {
    assert.equal((await get(port, '/%E0%A4%A')).status, 400);
    assert.equal((await get(port, '/%00')).status, 400);
    assert.equal((await get(port, '/', 'POST')).status, 405);
  });
});
