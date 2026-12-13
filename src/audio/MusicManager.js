// 主题背景音乐：站内轻量文件，首次交互后才加载，支持上传本地音乐。
const TRACKS = {
  christmas: { url: 'audio/christmas-night.mp3', title: 'Silent Night · 音乐盒' },
  birthday: { url: 'audio/birthday-wish.mp3', title: '生日快乐 · 温馨八音盒' },
};
const MAX_MUSIC = 5 * 1024 * 1024;

export class MusicManager {
  constructor(onState) {
    this.onState = onState;
    this.audio = new Audio();
    this.audio.loop = true;
    this.audio.preload = 'none';
    this.audio.volume = .55;
    this.themeId = null;
    this.title = '';
    this.custom = null;
    this.remote = null;
    this.failed = false;
    this.wanted = false;
    this.audio.addEventListener('playing', () => this.emit());
    this.audio.addEventListener('pause', () => this.emit());
    this.audio.addEventListener('error', () => {
      this.failed = true;
      this.emit();
      this.onState?.({ ...this.state(), error: '音乐加载失败，可试试重新进入或上传本地音乐。' });
    });
    this.emit();
  }

  state() {
    return {
      playing: !this.audio.paused, title: this.title || '未选择', failed: this.failed,
      custom: Boolean(this.custom), muted: this.audio.muted,
    };
  }

  emit() { this.onState?.(this.state()); }

  setTheme(id) {
    if (!TRACKS[id]) return;
    this.themeId = id;
    if (this.custom || this.remote) return;
    const track = TRACKS[id];
    if (!this.audio.src.endsWith(track.url)) {
      this.failed = false;
      this.audio.src = track.url;
      this.title = track.title;
      this.emit();
    }
  }

  async play() {
    if (!this.audio.src) return;
    this.wanted = true;
    try {
      await this.audio.play();
      this.failed = false;
    } catch (error) {
      // 自动播放被拦截时保持静音状态，等下一次点击再尝试。
      this.failed = error?.name === 'NotSupportedError';
    }
    this.emit();
  }

  pause() {
    this.wanted = false;
    this.audio.pause();
  }

  toggle() {
    if (this.audio.paused) this.play();
    else this.pause();
  }

  unlock() {
    if (this.wanted && this.audio.paused) this.play();
  }

  setVolume(value) { this.audio.volume = Math.max(0, Math.min(1, value)); }

  upload(file) {
    if (!file) return { ok: false, message: '' };
    if (!/^audio\//.test(file.type) && !/\.(mp3|m4a|wav|aac|ogg)$/i.test(file.name)) {
      return { ok: false, message: '请选择 MP3 / M4A / WAV 等音频文件。' };
    }
    const tooLarge = file.size > MAX_MUSIC;
    this.release();
    this.custom = URL.createObjectURL(file);
    this.audio.src = this.custom;
    this.title = file.name;
    this.failed = false;
    this.file = file;
    this.play();
    return {
      ok: true,
      message: tooLarge ? '音乐超过 5MB，只能在本机播放，分享链接会跳过它。' : '',
    };
  }

  get file() { return this._file || null; }

  set file(value) { this._file = value; }

  setRemote(url, title = '好友分享的音乐') {
    this.release();
    this.remote = url;
    this.audio.src = url;
    this.title = title;
    this.failed = false;
    this.play();
  }

  reset() {
    this.release();
    const track = TRACKS[this.themeId] ?? TRACKS.christmas;
    this.audio.src = track.url;
    this.title = track.title;
    this.failed = false;
    if (this.wanted) this.play();
    else this.emit();
  }

  release() {
    if (this.custom) URL.revokeObjectURL(this.custom);
    this.custom = null;
    this.remote = null;
    this._file = null;
  }

  dispose() {
    this.audio.pause();
    this.release();
    this.audio.src = '';
  }
}
