// 生成可直接双击打开的离线单文件 HTML（不含摄像头手势与分享后端）。
// 用法：node scripts/build-offline.mjs
import { build } from 'vite';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const outDir = path.join(root, 'dist-offline');
const target = path.join(root, '手势奇境-双击打开.html');
const offlineGestures = path.join(root, 'src/gestures/GestureManagerOffline.js');

await build({
  root,
  base: './',
  configFile: false,
  publicDir: false,
  logLevel: 'warn',
  plugins: [{
    name: 'offline-gestures',
    enforce: 'pre',
    resolveId(source) {
      if (/(^|[\\/])gestures[\\/]GestureManager\.js$/.test(source)) return offlineGestures;
      return null;
    },
  }],
  build: {
    outDir,
    emptyOutDir: true,
    assetsInlineLimit: 0,
    cssCodeSplit: false,
    rollupOptions: {
      input: path.join(root, 'index.html'),
      output: { inlineDynamicImports: true, entryFileNames: 'app.js', assetFileNames: 'app[extname]' },
    },
  },
});

const read = file => readFile(path.join(outDir, file), 'utf8');
const b64 = async file => (await readFile(path.join(root, file))).toString('base64');
let html = await read('index.html');

const scriptMatch = html.match(/<script[^>]*src="([^"]+)"[^>]*><\/script>/);
const styleMatch = html.match(/<link[^>]*rel="stylesheet"[^>]*>/);
if (!scriptMatch) throw new Error('找不到构建入口脚本');
let js = await read(scriptMatch[1].replace(/^\.\//, ''));
let css = '';
if (styleMatch) {
  const href = styleMatch[0].match(/href="([^"]+)"/)?.[1];
  if (href) css = await read(href.replace(/^\.\//, ''));
}

const font = await b64('public/fonts/serif.woff2');
const fontItalic = await b64('public/fonts/serif-italic.woff2');
css = css
  .replace(/url\((['"]?)\/?fonts\/serif-italic\.woff2\1\)/g, () => `url(data:font/woff2;base64,${fontItalic})`)
  .replace(/url\((['"]?)\/?fonts\/serif\.woff2\1\)/g, () => `url(data:font/woff2;base64,${font})`);

const audio = {
  'audio/christmas-night.mp3': await b64('public/audio/christmas-night.mp3'),
  'audio/birthday-wish.mp3': await b64('public/audio/birthday-wish.mp3'),
};
for (const [name, data] of Object.entries(audio)) {
  const pattern = new RegExp(`(['"\`])(?:\\./)?${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\1`, 'g');
  js = js.replace(pattern, () => JSON.stringify(`data:audio/mpeg;base64,${data}`));
}

// 相册默认图使用 const base="./photos/" 再拼文件名，先找到变量名再替换整段。
const baseMatch = js.match(/([A-Za-z_$][\w$]*)=["']\.?\/?photos\//);
if (baseMatch) {
  const variable = baseMatch[1];
  const photos = {
    '1.jpg': await b64('public/photos/1.jpg'),
    '2.jpg': await b64('public/photos/2.jpg'),
    '3.jpg': await b64('public/photos/3.jpg'),
    '4.jpg': await b64('public/photos/4.jpg'),
    '5.jpg': await b64('public/photos/5.jpg'),
    '6.jpg': await b64('public/photos/6.jpg'),
  };
  for (const [file, data] of Object.entries(photos)) {
    js = js.replaceAll(`${variable}+"${file}"`, JSON.stringify(`data:image/jpeg;base64,${data}`));
  }
}

js = js.replace(/<\/script/gi, () => '<\\/script');
html = html
  .replace(styleMatch?.[0] ?? '', () => `<style>${css}</style>`)
  .replace(scriptMatch[0], () => `<script type="module">${js}</script>`);

await writeFile(target, html);
console.log('离线文件已生成：', target, (Buffer.byteLength(html) / 1048576).toFixed(2) + 'MB');
