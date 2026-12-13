// 生成生日主题背景音乐：八音盒版《生日快乐》+ 柔和和声与混响。
// 用法：node scripts/render-birthday.mjs  →  public/audio/birthday-wish.wav
// 再用 ffmpeg 转成 mp3（见 README / 部署说明）。
import { writeFileSync } from 'node:fs';

const sr = 44100;
const bpm = 88;
const beat = 60 / bpm;

// 音名 → MIDI
const NOTES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (name) => {
  const match = /^([A-G])(#?)(-?\d)$/.exec(name);
  if (!match) throw new Error('bad note ' + name);
  return NOTES[match[1]] + (match[2] ? 1 : 0) + (Number(match[3]) + 1) * 12;
};
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

// [音名, 拍数]，null 表示休止
const melody = [
  ['G4', .75], ['G4', .25], ['A4', 1], ['G4', 1], ['C5', 1], ['B4', 1.75], [null, .25],
  ['G4', .75], ['G4', .25], ['A4', 1], ['G4', 1], ['D5', 1], ['C5', 1.75], [null, .25],
  ['G4', .75], ['G4', .25], ['G5', 1], ['E5', 1], ['C5', 1], ['B4', 1], ['A4', 1.75], [null, .25],
  ['F5', .75], ['F5', .25], ['E5', 1], ['C5', 1], ['D5', 1], ['C5', 1.75], [null, 1.25],
];
const verseBeats = melody.reduce((sum, [, b]) => sum + b, 0); // 24 拍 = 8 小节
const chords = ['C3', 'G2', 'C3', 'G2', 'C3', 'F2', 'G2', 'C3'];
const chordTones = { C3: ['C3', 'E3', 'G3'], G2: ['G2', 'B2', 'D3'], F2: ['F2', 'A2', 'C3'] };

const verses = 2;
const totalBeats = verseBeats * verses;
const tail = 2.4;
const length = Math.ceil((totalBeats * beat + tail) * sr);
const dry = new Float32Array(length);
const wet = new Float32Array(length);

function addBell(start, freq, gain, decay = 1.25) {
  const begin = Math.max(0, Math.floor(start * sr));
  const seconds = Math.min(3.2, decay * 3.2);
  const count = Math.min(length - begin, Math.floor(seconds * sr));
  const partials = [[1, 1], [2.003, .34], [3.008, .15], [4.02, .055], [5.4, .022]];
  for (const [ratio, amp] of partials) {
    const omega = 2 * Math.PI * freq * ratio;
    for (let i = 0; i < count; i++) {
      const t = i / sr;
      const attack = t < .004 ? t / .004 : 1;
      const envelope = attack * Math.exp(-t * (2.1 / decay)) * (1 - t / seconds);
      dry[begin + i] += Math.sin(omega * t + ratio) * amp * envelope * gain;
    }
  }
}

function addPad(start, freq, gain, beats) {
  const begin = Math.max(0, Math.floor(start * sr));
  const seconds = beats * beat + .9;
  const count = Math.min(length - begin, Math.floor(seconds * sr));
  for (let i = 0; i < count; i++) {
    const t = i / sr;
    const attack = Math.min(1, t / .42);
    const release = 1 - Math.max(0, (t - seconds + .9) / .9);
    const envelope = attack * Math.max(0, release) * Math.exp(-t * .34);
    const vib = 1 + .0018 * Math.sin(t * 4.6 + freq);
    dry[begin + i] += (Math.sin(2 * Math.PI * freq * vib * t) + .28 * Math.sin(4 * Math.PI * freq * t)) * envelope * gain;
  }
}

for (let verse = 0; verse < verses; verse++) {
  const offsetBeats = verse * verseBeats;
  let cursor = 0;
  for (const [name, beats] of melody) {
    if (name) {
      const start = (offsetBeats + cursor) * beat;
      const midiNote = midi(name);
      addBell(start, hz(midiNote), .34, 1.35);
      // 第二遍加入一层轻八度，音色更通透
      if (verse === 1) addBell(start + .012, hz(midiNote + 12), .07, .95);
    }
    cursor += beats;
  }
  for (let bar = 0; bar < 8; bar++) {
    const start = (offsetBeats + bar * 3) * beat;
    const chord = chords[bar];
    const tones = chordTones[chord];
    addPad(start, hz(midi(chord)), .11, 3);
    for (const tone of tones) addPad(start, hz(midi(tone) + 12), .028, 3);
    // 轻柔琶音
    for (let step = 0; step < 6; step++) {
      const tone = tones[step % tones.length];
      addBell(start + step * (beat / 2), hz(midi(tone) + 24), .022, .55);
    }
  }
}

// 简单多抽头混响，制造温暖的房间感
const taps = [[.083, .30], [.127, .23], [.179, .17], [.241, .12], [.317, .085], [.421, .06]];
for (const [time, gain] of taps) {
  const shift = Math.floor(time * sr);
  for (let i = shift; i < length; i++) wet[i] += dry[i - shift] * gain;
}
// 一阶低通让混响更柔和
let smooth = 0;
for (let i = 0; i < length; i++) {
  smooth += (wet[i] - smooth) * .3;
  wet[i] = smooth;
}

const mix = new Float32Array(length);
let peak = 0;
for (let i = 0; i < length; i++) {
  const t = i / sr;
  const fadeIn = Math.min(1, t / .8);
  const fadeOut = Math.min(1, Math.max(0, (length / sr - t) / 2));
  mix[i] = (dry[i] + wet[i] * .9) * fadeIn * fadeOut;
  peak = Math.max(peak, Math.abs(mix[i]));
}
const normal = peak > 0 ? .86 / peak : 1;

const buffer = Buffer.alloc(44 + length * 2);
buffer.write('RIFF', 0);
buffer.writeUInt32LE(36 + length * 2, 4);
buffer.write('WAVE', 8);
buffer.write('fmt ', 12);
buffer.writeUInt32LE(16, 16);
buffer.writeUInt16LE(1, 20);
buffer.writeUInt16LE(1, 22);
buffer.writeUInt32LE(sr, 24);
buffer.writeUInt32LE(sr * 2, 28);
buffer.writeUInt16LE(2, 32);
buffer.writeUInt16LE(16, 34);
buffer.write('data', 36);
buffer.writeUInt32LE(length * 2, 40);
for (let i = 0; i < length; i++) {
  const value = Math.max(-1, Math.min(1, mix[i] * normal));
  buffer.writeInt16LE(Math.round(value * 32767), 44 + i * 2);
}
writeFileSync(new URL('../public/audio/birthday-wish.wav', import.meta.url), buffer);
console.log('birthday-wish.wav', (length / sr).toFixed(1) + 's', (buffer.length / 1024).toFixed(0) + 'KB');
