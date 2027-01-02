const TET_MUSIC_URL = '/assets/nhac/nhac-tet.mp3';

/**
 * InkAudioEngine
 * - Nhạc nền: Phát lặp bản nhạc Tết trong public/assets/nhac (dự án tự soạn, không vướng bản quyền),
 *   tự động hạ nhỏ âm lượng (ducking) khi có giọng đọc để không bị đè tiếng hay rè/xước.
 * - Tiếng trong sân chữ: mài mực, ngòi bút, trống, đóng triện, đều tổng hợp bằng Web Audio.
 * - Giọng đọc: Hàng đợi ZeroTTS phát tuần tự mượt mà.
 */
class InkAudioEngine {
  constructor() {
    this.ctx = null;
    this.sfxEnabled = localStorage.getItem('ongdo_sfx_enabled') !== 'false';
    this.sfxVolume = Math.max(0, Math.min(1, Number(localStorage.getItem('ongdo_sfx_vol') ?? 0.8) || 0));
    this.sfxGain = null;
    this.bgMusicEnabled = true;
    this.ttsEnabled = true;

    // Nhạc nền: mặc định 65%, cho phép chỉnh trực tiếp 0% - 100%
    const savedMusicVol = parseFloat(localStorage.getItem('ongdo_music_vol'));
    const savedTtsVol = parseFloat(localStorage.getItem('ongdo_tts_vol'));
    this.bgBaseVolume = Number.isFinite(savedMusicVol) ? Math.max(0, Math.min(1, savedMusicVol)) : 0.65;
    this.ttsVolume = Number.isFinite(savedTtsVol) ? Math.max(0, Math.min(1, savedTtsVol)) : 0.95;

    this.musicGain = null;
    this.musicSource = null;
    this.musicLoading = null;
    this.musicDucked = false;
    this.cue = null; // tiếng tim, quà hay nhạc nổ hũ đang phát
    this.cueGain = null;
    this.cueFiles = new Map();
    this.ttsQueue = [];
    this.ttsPlaying = false;
    this.currentAudio = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    // Route every synthesized SFX through one shared dynamics stage. Several
    // layered sounds (e.g. a drum over the brush) can
    // otherwise sum above full scale when effects overlap.
    if (!this.sfxOutput) {
      if (typeof this.ctx.createDynamicsCompressor === 'function') {
        this.sfxOutput = this.ctx.createDynamicsCompressor();
        this.sfxOutput.threshold.setValueAtTime(-8, this.ctx.currentTime);
        this.sfxOutput.knee.setValueAtTime(12, this.ctx.currentTime);
        this.sfxOutput.ratio.setValueAtTime(10, this.ctx.currentTime);
        this.sfxOutput.attack.setValueAtTime(0.003, this.ctx.currentTime);
        this.sfxOutput.release.setValueAtTime(0.22, this.ctx.currentTime);
        this.sfxOutput.connect(this.ctx.destination);
      } else {
        this.sfxOutput = this.ctx.destination;
      }
    }
    if (!this.sfxGain) {
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.connect(this.sfxOutput);
    }
    this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? this.sfxVolume : 0, this.ctx.currentTime, 0.025);
    if (this.bgMusicEnabled) {
      this.startMusic();
    }
    return this.ctx;
  }

  // --------------------------------------------------------------------------
  // 1. NHẠC NỀN (TỰ HẠ NHỎ KHI CÓ GIỌNG ĐỌC)
  // --------------------------------------------------------------------------
  getDuckedVolume() {
    return this.bgBaseVolume * 0.35;
  }

  setMusicVolume(vol) {
    const v = Math.max(0, Math.min(1, Number(vol)));
    if (!Number.isFinite(v)) return;
    this.bgBaseVolume = v;
    try {
      localStorage.setItem('ongdo_music_vol', String(v));
    } catch (_) {}
    this.applyMusicVolume();
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = Boolean(enabled);
    try { localStorage.setItem('ongdo_sfx_enabled', String(this.sfxEnabled)); } catch (_) {}
    if (this.ctx && this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? this.sfxVolume : 0, this.ctx.currentTime, 0.025);
    }
  }

  setSfxVolume(vol) {
    const value = Number(vol);
    if (!Number.isFinite(value)) return;
    this.sfxVolume = Math.max(0, Math.min(1, value));
    try { localStorage.setItem('ongdo_sfx_vol', String(this.sfxVolume)); } catch (_) {}
    if (this.ctx && this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? this.sfxVolume : 0, this.ctx.currentTime, 0.025);
    }
  }

  setTtsVolume(vol) {
    const v = Math.max(0, Math.min(1, Number(vol)));
    if (!Number.isFinite(v)) return;
    this.ttsVolume = v;
    try {
      localStorage.setItem('ongdo_tts_vol', String(v));
    } catch (_) {}
    if (this.currentAudio) {
      this.currentAudio.volume = this.ttsVolume;
    }
  }

  /** Gọi lại nhiều lần cũng chỉ có một bản nhạc chạy; chưa bật âm thanh thì chờ ensureContext gọi. */
  async startMusic() {
    if (!this.bgMusicEnabled || !this.ctx || this.musicSource) return;
    this.musicLoading ??= this.loadMusic();
    const buffer = await this.musicLoading;
    // Trong lúc tải, người trực có thể đã tắt nhạc hoặc một lời gọi khác đã phát rồi.
    if (!buffer || !this.bgMusicEnabled || this.musicSource) return;
    if (!this.musicGain) {
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0;
      this.musicGain.connect(this.ctx.destination);
    }
    this.musicSource = this.ctx.createBufferSource();
    this.musicSource.buffer = buffer;
    this.musicSource.loop = true;
    this.musicSource.connect(this.musicGain);
    this.musicSource.start();
    this.applyMusicVolume();
  }

  async loadMusic() {
    try {
      const response = await fetch(TET_MUSIC_URL);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await this.ctx.decodeAudioData(await response.arrayBuffer());
    } catch (err) {
      console.warn('[Nhạc nền] Không tải được nhạc Tết:', err);
      return null;
    }
  }

  applyMusicVolume() {
    if (!this.musicGain) return;
    const volume = this.musicDucked ? this.getDuckedVolume() : this.bgBaseVolume;
    this.musicGain.gain.setTargetAtTime(volume * (this.cue?.music ?? 1), this.ctx.currentTime, 0.15);
  }

  stopMusic() {
    if (!this.musicSource) return;
    this.musicSource.stop();
    this.musicSource.disconnect();
    this.musicSource = null;
  }

  setBgDucking(ducked) {
    this.musicDucked = ducked;
    this.applyMusicVolume();
    this.cueGain?.gain.setTargetAtTime(this.cueVolume(), this.ctx.currentTime, 0.12);
  }

  // --------------------------------------------------------------------------
  // 2. TIẾNG TRONG SÂN CHỮ
  // --------------------------------------------------------------------------
  /** Tiếng sột soạt qua một dải tần: nền chung của tiếng mài mực và tiếng bút. */
  playRustle({ at = 0, duration, frequency, q = 0.8, volume }) {
    const ctx = this.ensureContext();
    const start = ctx.currentTime + at;
    const source = ctx.createBufferSource();
    source.buffer = (this.rustleBuffer ??= this.createNoiseBuffer(1));
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(frequency, start);
    filter.frequency.linearRampToValueAtTime(frequency * 0.7, start + duration);
    filter.Q.setValueAtTime(q, start);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + duration * 0.3);
    gain.gain.linearRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain || ctx.destination);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    source.start(start);
    source.stop(start + duration + 0.02);
  }

  playInkGrind(intensity = 1) {
    if (!this.sfxEnabled) return;
    try {
      const turns = intensity >= 1 ? 4 : 1;
      for (let i = 0; i < turns; i++) {
        this.playRustle({ at: i * 0.44, duration: 0.38, frequency: 900 + (i % 2) * 220, q: 1.4, volume: 0.09 * intensity });
      }
    } catch (_) {}
  }

  playBrushStroke(duration = 0.4) {
    if (!this.sfxEnabled) return;
    try {
      this.playRustle({ duration: Math.max(0.12, Math.min(1.2, duration)), frequency: 2600, q: 0.6, volume: 0.05 });
    } catch (_) {}
  }

  playDrum(intensity = 1) {
    this.playThump({ from: 150, to: 58, decay: 0.55, volume: 0.42 * Math.min(1, intensity) });
  }

  playStamp() {
    this.playThump({ from: 240, to: 90, decay: 0.14, volume: 0.3 });
  }

  playClink(at, volume = 0.05) {
    const pitch = 2300 + Math.random() * 1900;
    this.playThump({ at, from: pitch, to: pitch * 0.97, decay: 0.16, volume });
  }

  /** Tiền đồng lắc trong hũ, càng về cuối càng dồn. */
  playJarShake(seconds) {
    if (!this.sfxEnabled) return;
    for (let i = 0; i < 16; i++) this.playClink(seconds * Math.sqrt(i / 16), 0.04);
    for (let i = 0; i < 4; i++) this.playThump({ at: seconds * (0.5 + i * 0.12), from: 130, to: 70, decay: 0.2, volume: 0.12 + i * 0.05 });
  }

  /** Hũ vỡ: một tiếng nổ trầm, rồi tiền rơi lanh canh thưa dần. */
  playJarBurst() {
    if (!this.sfxEnabled) return;
    try {
      this.playThump({ from: 170, to: 42, decay: 1.1, volume: 0.6 });
      this.playRustle({ duration: 0.5, frequency: 700, q: 0.3, volume: 0.4 });
      for (let i = 0; i < 26; i++) this.playClink(0.12 + 2.4 * (i / 26) ** 1.5, 0.06 * (1 - i / 34));
    } catch (_) {}
  }

  /** Tiếng tim, quà nhỏ lại khi có giọng đọc, để vẫn nghe rõ lời ông đồ. */
  cueVolume() {
    return this.musicDucked ? 0.35 : 1;
  }

  /** Tải sẵn để quà tới là có tiếng ngay. */
  loadCues(urls) {
    const ctx = this.ensureContext();
    for (const url of urls) {
      if (this.cueFiles.has(url)) continue;
      this.cueFiles.set(url, null);
      fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`HTTP ${res.status}`))))
        .then((data) => ctx.decodeAudioData(data))
        .then((buffer) => this.cueFiles.set(url, buffer))
        .catch((err) => {
          this.cueFiles.delete(url);
          console.warn('[Tiếng quà] Không tải được', url, err);
        });
    }
  }

  /**
   * Mỗi lúc chỉ một tiếng: mốc thấp hơn thì nhường, bằng hoặc cao hơn thì thay tiếng đang phát.
   * `music` là phần nhạc nền còn giữ lại trong lúc phát, `from` là phát từ giây thứ mấy. Trả về false khi file chưa sẵn sàng hoặc đã tắt hiệu ứng.
   */
  playCue(url, { level = 0, music = 0.5, from = 0 } = {}) {
    const buffer = this.cueFiles.get(url);
    if (!this.sfxEnabled || !buffer) return false;
    const ctx = this.ensureContext();
    if (this.cue && this.cue.level > level) return true;
    this.stopCue();
    if (!this.cueGain) {
      this.cueGain = ctx.createGain();
      this.cueGain.gain.value = this.cueVolume();
      this.cueGain.connect(this.sfxGain);
    }
    const source = ctx.createBufferSource();
    const fade = ctx.createGain();
    source.buffer = buffer;
    source.connect(fade).connect(this.cueGain);
    const cue = this.cue = { level, music, source, fade };
    source.onended = () => {
      fade.disconnect();
      if (this.cue !== cue) return;
      this.cue = null;
      this.applyMusicVolume();
    };
    source.start(0, from);
    this.applyMusicVolume();
    return true;
  }

  stopCue() {
    if (!this.cue) return;
    const { source, fade } = this.cue;
    this.cue = null;
    fade.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    source.stop(this.ctx.currentTime + 0.25);
  }

  playThump({ at = 0, from, to, decay, volume }) {
    if (!this.sfxEnabled) return;
    try {
      const ctx = this.ensureContext();
      const now = ctx.currentTime + at;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(from, now);
      osc.frequency.exponentialRampToValueAtTime(to, now + decay * 0.35);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + decay);
      osc.connect(gain);
      gain.connect(this.sfxGain || ctx.destination);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(now);
      osc.stop(now + decay + 0.02);
    } catch (_) {}
  }

  createNoiseBuffer(seconds = 0.5) {
    const ctx = this.ensureContext();
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length * 0.18);
    return buffer;
  }

  // --------------------------------------------------------------------------
  // 3. ZEROTTS VOICE QUEUE & PREFETCHER
  // --------------------------------------------------------------------------
  /**
   * Xếp một câu đã có tiếng vào hàng, phát lần lượt.
   * @param {{id?:string, onStart?:() => void, onEnd?:(result:'read'|'error'|'off'|'stopped') => void}} [options]
   *   id: lượt của câu này, để hushTts ngừng đúng câu
   */
  enqueueTts(url, { id = '', onStart = () => {}, onEnd = () => {} } = {}) {
    if (!this.ttsEnabled || !url) return onEnd(url ? 'off' : 'error');
    if (this.ttsQueue.length >= 6) this.ttsQueue.shift().onEnd('error');
    this.ttsQueue.push({ id, url, onStart, onEnd });
    this.processTtsQueue();
  }

  /** Ngừng câu đang phát và bỏ các câu đang xếp hàng của lượt này. */
  hushTts(id) {
    const dropped = this.ttsQueue.filter((item) => item.id === id);
    this.ttsQueue = this.ttsQueue.filter((item) => item.id !== id);
    for (const item of dropped) item.onEnd('stopped');
    if (this.ttsNow?.id === id) this.stopAudio?.();
  }

  async fetchZeroTtsAudio(text, voice = 'huuduc', pace) {
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice, pace })
      });
      const data = await res.json();
      if (data && data.ok && data.url) {
        return data;
      }
      return { ok: false, error: data?.error || 'ZeroTTS unavailable' };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  async processTtsQueue() {
    if (this.ttsPlaying || this.ttsQueue.length === 0) return;
    this.ttsPlaying = true;
    const { url, onStart, onEnd } = this.ttsNow = this.ttsQueue.shift();
    this.setBgDucking(true);
    onStart();
    onEnd(await this.playWavUrl(url));
    this.ttsNow = null;
    this.ttsPlaying = false;
    if (this.ttsQueue.length === 0) this.setBgDucking(false);
    else setTimeout(() => this.processTtsQueue(), 250);
  }

  playWavUrl(url) {
    return new Promise((resolve) => {
      const finish = (result) => {
        this.currentAudio = null;
        this.stopAudio = null;
        resolve(result);
      };
      try {
        const audio = new Audio(url);
        this.currentAudio = audio;
        this.stopAudio = () => {
          finish('stopped'); // trước khi dừng, vì dừng lúc đang tải làm play() báo lỗi
          audio.pause();
        };
        audio.volume = this.ttsVolume;
        audio.onended = () => finish('read');
        audio.onerror = () => finish('error');
        audio.play()?.catch?.(() => { if (this.currentAudio === audio) finish('error'); });
      } catch (_) {
        finish('error');
      }
    });
  }
}

window.InkAudioEngine = InkAudioEngine;
