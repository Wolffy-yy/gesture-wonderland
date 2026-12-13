// 本地完整版服务器：静态托管 dist，并在本机模拟分享接口（数据存在 .local-gifts）。
// 这样在 http://127.0.0.1:8788 可以使用摄像头手势和分享功能。
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, unlink, stat } from 'node:fs/promises';
import { exec } from 'node:child_process';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const dist = path.join(root, 'dist');
const store = path.join(root, '.local-gifts');
const port = Number(process.env.PORT) || 8788;
const ttl = 30 * 24 * 60 * 60 * 1000;
const maxBody = 6 * 1024 * 1024;
const maxAudio = 8 * 1024 * 1024;

await mkdir(store, { recursive: true });

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg',
  '.wasm': 'application/wasm', '.task': 'application/octet-stream',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
};

const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'cache-control': 'no-store', ...headers });
  res.end(body);
};
const json = (res, status, value) => send(res, status, JSON.stringify(value), { 'content-type': 'application/json; charset=utf-8' });

function body(request, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    request.on('data', chunk => {
      size += chunk.length;
      if (size > limit) { reject(new Error('too-large')); request.destroy(); return; }
      chunks.push(chunk);
    });
    request.on('end', () => resolve(Buffer.concat(chunks)));
    request.on('error', reject);
  });
}

const metaPath = id => path.join(store, `${id}.meta.json`);
const jsonPath = id => path.join(store, `${id}.json`);
const audioPath = id => path.join(store, `${id}.audio`);

async function readMeta(id) {
  try { return JSON.parse(await readFile(metaPath(id), 'utf8')); } catch { return {}; }
}
async function writeMeta(id, extra) {
  const meta = { ...(await readMeta(id)), ...extra };
  await writeFile(metaPath(id), JSON.stringify(meta));
}

async function api(request, response, url) {
  const id = url.searchParams.get('id') || '';
  if (request.method === 'POST') {
    let data;
    try { data = await body(request, maxBody); } catch { return json(response, 413, { error: 'too-large' }); }
    const newId = crypto.randomBytes(8).toString('hex');
    await writeFile(jsonPath(newId), data);
    await writeMeta(newId, { createdAt: Date.now(), jsonType: 'application/json' });
    return json(response, 200, { id: newId });
  }
  if (!/^[a-f0-9]{16}$/.test(id)) return json(response, 400, { error: 'bad-id' });
  const audio = url.searchParams.get('audio') === '1';
  const meta = await readMeta(id);
  const expired = meta.createdAt && Date.now() - meta.createdAt > ttl;

  if (request.method === 'GET') {
    if (expired) {
      await Promise.all(['.json', '.audio', '.meta.json'].map(ext => unlink(path.join(store, id + ext)).catch(() => {})));
      return json(response, 410, { error: 'expired' });
    }
    if (audio) {
      try {
        const data = await readFile(audioPath(id));
        return send(response, 200, data, { 'content-type': meta.audioType || 'audio/mpeg', 'cache-control': 'public, max-age=86400' });
      } catch { return json(response, 404, { error: 'audio-not-found' }); }
    }
    try {
      const data = await readFile(jsonPath(id));
      return send(response, 200, data, { 'content-type': meta.jsonType || 'application/json' });
    } catch { return json(response, 404, { error: 'not-found' }); }
  }

  if (request.method === 'PUT') {
    const type = request.headers['content-type'] || '';
    if (!/^audio\//.test(type)) return json(response, 415, { error: 'bad-audio' });
    let data;
    try { data = await body(request, maxAudio); } catch { return json(response, 413, { error: 'audio-too-large' }); }
    await writeFile(audioPath(id), data);
    await writeMeta(id, { createdAt: meta.createdAt || Date.now(), audioType: type });
    return json(response, 200, { ok: true });
  }

  if (request.method === 'DELETE') {
    await Promise.all(['.json', '.audio', '.meta.json'].map(ext => unlink(path.join(store, id + ext)).catch(() => {})));
    return json(response, 200, { ok: true });
  }

  return json(response, 405, { error: 'method' });
}

async function serveStatic(response, pathname) {
  let file = path.join(dist, decodeURIComponent(pathname));
  if (!file.startsWith(dist)) return send(response, 403, 'forbidden');
  let info = await stat(file).catch(() => null);
  if (!info || info.isDirectory()) {
    if (path.extname(pathname)) return send(response, 404, 'not found');
    file = path.join(dist, 'index.html');
    info = await stat(file).catch(() => null);
  }
  if (!info) return send(response, 404, 'not found');
  const data = await readFile(file);
  const ext = path.extname(file).toLowerCase();
  send(response, 200, data, {
    'content-type': types[ext] || 'application/octet-stream',
    'cache-control': ext === '.html' ? 'public, max-age=0, must-revalidate' : 'public, max-age=31536000, immutable',
  });
}

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host || `127.0.0.1:${port}`}`);
    if (url.pathname === '/api/gift') return await api(request, response, url);
    return await serveStatic(response, url.pathname);
  } catch (error) {
    console.error(error);
    send(response, 500, 'server error');
  }
});

server.listen(port, '127.0.0.1', () => {
  const address = `http://127.0.0.1:${port}`;
  console.log(`完整版已启动：${address}`);
  console.log('摄像头手势和分享链接可用，关闭这个窗口即停止。');
  if (process.platform === 'win32') exec(`start "" "${address}"`);
});
