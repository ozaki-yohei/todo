// 依存パッケージなしで public/ を配信する開発用の静的ファイルサーバー
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

/** @param {string} rootDir 配信するディレクトリ */
export function createStaticServer(rootDir) {
  const root = resolve(rootDir);

  return createServer(async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }

    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch {
      res.writeHead(400).end('Bad Request');
      return;
    }
    if (pathname.includes('\0')) {
      res.writeHead(400).end('Bad Request');
      return;
    }
    if (pathname.endsWith('/')) pathname += 'index.html';

    // ルートディレクトリの外（../ など）は配信しない
    const filePath = resolve(root, `.${pathname}`);
    if (!filePath.startsWith(root + sep)) {
      res.writeHead(403).end('Forbidden');
      return;
    }

    try {
      const body = await readFile(filePath);
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[extname(filePath)] ?? 'application/octet-stream',
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch (error) {
      const notFound = ['ENOENT', 'EISDIR', 'ENOTDIR'].includes(error.code);
      res.writeHead(notFound ? 404 : 500).end(notFound ? 'Not Found' : 'Internal Server Error');
    }
  });
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const port = Number(process.env.PORT ?? 3000);
  const host = process.env.HOST ?? '127.0.0.1';
  const server = createStaticServer(fileURLToPath(new URL('./public', import.meta.url)));

  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error(`ポート ${port} は使用中です。PORT=${port + 1} npm start のように別のポートを指定してください。`);
    } else {
      console.error(error);
    }
    process.exit(1);
  });

  server.listen(port, host, () => {
    const shownHost = host === '0.0.0.0' || host === '::' ? 'localhost' : host;
    console.log(`TODO アプリを起動しました: http://${shownHost}:${port}`);
    console.log('終了するには Ctrl+C を押してください。');
  });
}
