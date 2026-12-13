// 分享后端：优先 Cloudflare R2，旧数据可回退 KV。
const endpoint = '/api/gift';
const MAX_PHOTO_CHARS = 900 * 1024;
const MAX_AUDIO_BYTES = 5 * 1024 * 1024;
const TIMEOUT = 25000;

async function loadBitmap(file) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file); } catch {}
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function compressPhoto(file, max = 1440, quality = .82) {
  const source = await loadBitmap(file);
  const width = source.width || source.naturalWidth;
  const height = source.height || source.naturalHeight;
  const ratio = Math.min(1, max / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
  source.close?.();
  let data = canvas.toDataURL('image/webp', quality);
  if (!data.startsWith('data:image/webp')) data = canvas.toDataURL('image/jpeg', quality);
  return data;
}

async function request(url, options = {}, timeout = TIMEOUT) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function createShareLink({ theme, palette, name, message, photos, audioFile, onProgress, onAudioProgress }) {
  if (location.protocol === 'file:') throw new Error('unavailable');
  const audioSkipped = Boolean(audioFile && audioFile.size > MAX_AUDIO_BYTES);
  const syncAudio = audioFile && !audioSkipped ? audioFile : null;

  const payloadPhotos = [];
  for (let index = 0; index < photos.length; index++) {
    const item = photos[index];
    if (!item.blob) continue;
    const data = await compressPhoto(item.blob, 1280, .8);
    if (data.length > MAX_PHOTO_CHARS) throw new Error('photo-too-large');
    payloadPhotos.push({ name: item.name, data });
    onProgress?.(index + 1, photos.length);
  }
  // 预留 JSON 与歌词文本的空间，超出的照片不再塞进链接，避免整份分享失败。
  const included = [];
  let budget = 4.6 * 1024 * 1024;
  for (const item of payloadPhotos) {
    const size = JSON.stringify(item).length;
    if (included.length && size > budget) break;
    included.push(item);
    budget -= size;
  }
  const photosSkipped = payloadPhotos.length - included.length;

  const body = JSON.stringify({
    theme, palette, name, message, photos: included,
    audioName: syncAudio?.name || '', hasAudio: Boolean(syncAudio),
  });
  if (body.length > 5 * 1024 * 1024) throw new Error('too-large');

  let response;
  try {
    response = await request(endpoint, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body,
    });
  } catch {
    throw new Error('network');
  }
  const type = response.headers.get('content-type') || '';
  if (!type.includes('application/json')) throw new Error('unavailable');
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'failed');

  let hasAudio = false;
  let audioFailed = false;
  if (syncAudio) {
    onAudioProgress?.('正在上传音乐…');
    for (let attempt = 0; attempt < 2 && !hasAudio; attempt++) {
      let audioResponse;
      try {
        audioResponse = await request(`${endpoint}?id=${encodeURIComponent(result.id)}`, {
          method: 'PUT',
          headers: { 'content-type': syncAudio.type || 'audio/mpeg' },
          body: syncAudio,
        }, 40000);
      } catch {
        if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 900));
        continue;
      }
      if (audioResponse.ok) hasAudio = true;
      break;
    }
    if (!hasAudio) audioFailed = true;
    onAudioProgress?.('');
  }

  return {
    id: result.id, hasAudio, audioSkipped, audioFailed,
    photosIncluded: included.length, photosSkipped,
    url: `${location.origin}${location.pathname}?gift=${result.id}`,
  };
}

async function fetchWithRetry(url, attempts = 3) {
  let response;
  for (let index = 0; index < attempts; index++) {
    response = await request(url);
    if (response.status !== 404 || index === attempts - 1) return response;
    await new Promise(resolve => setTimeout(resolve, 1500));
  }
  return response;
}

export async function loadGift(id) {
  if (location.protocol === 'file:') throw new Error('unavailable');
  let response;
  try {
    response = await fetchWithRetry(`${endpoint}?id=${encodeURIComponent(id)}`);
  } catch {
    throw new Error('network');
  }
  const type = response.headers.get('content-type') || '';
  if (!type.includes('application/json')) throw new Error('unavailable');
  const result = await response.json().catch(() => ({}));
  if (response.status === 404) throw new Error('not-found');
  if (response.status === 410) throw new Error('expired');
  if (!response.ok) throw new Error(result.error || 'failed');
  return result;
}

export async function loadGiftAudio(id) {
  if (location.protocol === 'file:') throw new Error('unavailable');
  const response = await fetchWithRetry(`${endpoint}?id=${encodeURIComponent(id)}&audio=1`);
  if (!response.ok) throw new Error('audio-failed');
  return response.blob();
}
