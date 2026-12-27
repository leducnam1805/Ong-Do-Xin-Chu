/**
 * InkAudioEngine
 * - Nhạc nền: Phát ambience tổng hợp lặp vô tận êm dịu (có thể thay bằng bản thu hợp lệ),
 *   tự động hạ nhỏ âm lượng (ducking) khi có giọng đọc để không bị đè tiếng hay rè/xước.
 * - Tiếng trong sân chữ: mài mực, ngòi bút, trống, đóng triện, đều tổng hợp bằng Web Audio.
 * - Giọng đọc: Hàng đợi ZeroTTS phát tuần tự mượt mà.
 */
class InkAudioEngine {
  constructor() {
    this.ctx = null;
    this.unlocked = false;
    this.sfxEnabled = localStorage.getItem('ongdo_sfx_enabled') !== 'false';
    this.sfxVolume = Math.max(0, Math.min(1, Number(localStorage.getItem('ongdo_sfx_vol') ?? 0.8) || 0));
    this.sfxGain = null;
    this.bgMusicEnabled = true;
    this.ttsEnabled = true;
    this.ttsVoice = 'huuduc';

    // Nhạc nền: mặc định 65%, cho phép chỉnh trực tiếp 0% - 100%
    const savedMusicVol = parseFloat(localStorage.getItem('ongdo_music_vol'));
    const savedTtsVol = parseFloat(localStorage.getItem('ongdo_tts_vol'));
    this.bgBaseVolume = Number.isFinite(savedMusicVol) ? Math.max(0, Math.min(1, savedMusicVol)) : 0.65;
    this.ttsVolume = Number.isFinite(savedTtsVol) ? Math.max(0, Math.min(1, savedTtsVol)) : 0.95;

    // Chưa có bản nhạc nào trong public/assets nên dùng giai điệu ngũ cung tự tổng hợp.
    this.useSynthMusicFallback = true;
    this.synthBgTimer = null;
    this.bgAudio = null;
    this.ttsQueue = [];
    this.ttsPlaying = false;
    this.currentAudio = null;
    this.onTtsStateChange = null;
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
    this.unlocked = true;
    if (this.bgMusicEnabled) {
      this.startMusic();
    }
    return this.ctx;
  }

  // --------------------------------------------------------------------------
  // 1. NHẠC NỀN (TỰ HẠ NHỎ KHI CÓ GIỌNG ĐỌC)
  // --------------------------------------------------------------------------
  getDuckedVolume() {
    return Math.max(0.08, +(this.bgBaseVolume * 0.35).toFixed(2));
  }

  setMusicVolume(vol) {
    const v = Math.max(0, Math.min(1, Number(vol)));
    if (!Number.isFinite(v)) return;
    this.bgBaseVolume = v;
    try {
      localStorage.setItem('ongdo_music_vol', String(v));
    } catch (_) {}
    if (this.bgAudio && !this.useSynthMusicFallback) {
      this.bgAudio.volume = this.ttsPlaying ? this.getDuckedVolume() : this.bgBaseVolume;
    }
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

  startMusic() {
    if (!this.bgMusicEnabled) return;
    if (this.useSynthMusicFallback) {
      this.startSynthMusic();
      return;
    }
    try {
      this.bgAudio.volume = this.ttsPlaying ? this.getDuckedVolume() : this.bgBaseVolume;
      if (this.bgAudio.paused) {
        const p = this.bgAudio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            if (this.bgAudio.error) {
              this.useSynthMusicFallback = true;
              this.startSynthMusic();
            }
          });
        }
      }
    } catch (_) {
      this.useSynthMusicFallback = true;
      this.startSynthMusic();
    }
  }

  startSynthMusic() {
    if (!this.bgMusicEnabled || this.synthBgTimer) return;
    const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
    let step = 0;
    const playNote = () => {
      if (!this.bgMusicEnabled || !this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        const freq = PENTATONIC[step % PENTATONIC.length];
        step++;
        const vol = (this.ttsPlaying ? this.getDuckedVolume() : this.bgBaseVolume) * 0.18;
        if (vol <= 0.002) return;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(vol, now + 0.6);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 4.2);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.onended = () => {
          osc.disconnect();
          gain.disconnect();
        };
        osc.start(now);
        osc.stop(now + 4.25);
      } catch (_) {}
    };
    playNote();
    this.synthBgTimer = setInterval(playNote, 3600);
  }

  stopMusic() {
    this.bgAudio?.pause();
    if (this.synthBgTimer) {
      clearInterval(this.synthBgTimer);
      this.synthBgTimer = null;
    }
  }

  setBgDucking(ducked) {
    if (!this.bgMusicEnabled) return;
    try {
      if (!this.useSynthMusicFallback && this.bgAudio) {
        this.bgAudio.volume = ducked ? this.getDuckedVolume() : this.bgBaseVolume;
      }
    } catch (_) {}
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

  playThump({ from, to, decay, volume }) {
    if (!this.sfxEnabled) return;
    try {
      const ctx = this.ensureContext();
      const now = ctx.currentTime;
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
  enqueueTts(text, options = {}) {
    const onStart = typeof options.onStart === 'function' ? options.onStart : null;
    const onEnd = typeof options.onEnd === 'function' ? options.onEnd : null;

    if (!this.ttsEnabled) {
      if (onStart) onStart();
      if (onEnd) setTimeout(onEnd, 5500);
      return;
    }
    const clean = String(text || '').trim();
    if (!clean) {
      if (onStart) onStart();
      if (onEnd) setTimeout(onEnd, 5500);
      return;
    }

    if (this.ttsQueue.length >= 6) {
      const dropped = this.ttsQueue.shift();
      if (dropped?.onStart) dropped.onStart();
      if (dropped?.onEnd) dropped.onEnd();
    }

    const item = {
      id: `tts_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text: clean,
      voice: (options.voice || this.ttsVoice || 'huuduc').toLowerCase(),
      url: options.url || null,
      onStart,
      onEnd,
      fetchPromise: null
    };

    if (!item.url) {
      item.fetchPromise = this.fetchZeroTtsAudio(item.text, item.voice);
    }

    this.ttsQueue.push(item);
    this.processTtsQueue();
  }

  async fetchZeroTtsAudio(text, voice = 'huuduc') {
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice })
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
    const item = this.ttsQueue.shift();

    try {
      let audioUrl = item.url;
      if (!audioUrl && item.fetchPromise) {
        const res = await item.fetchPromise;
        if (res && res.ok && res.url) {
          audioUrl = res.url;
        }
      }

      if (audioUrl) {
        this.setBgDucking(true);
        if (this.onTtsStateChange) {
          this.onTtsStateChange({ speaking: true, synthesizing: false, text: item.text });
        }
        if (item.onStart) item.onStart();
        await this.playWavUrl(audioUrl);
        if (item.onEnd) item.onEnd();
      } else {
        if (item.onStart) item.onStart();
        if (item.onEnd) setTimeout(item.onEnd, 5500);
      }
    } catch (err) {
      console.warn('[ZeroTTS Playback Warning]', err);
      if (item.onStart) item.onStart();
      if (item.onEnd) item.onEnd();
    } finally {
      this.ttsPlaying = false;
      if (this.ttsQueue.length === 0) {
        this.setBgDucking(false);
        if (this.onTtsStateChange) {
          this.onTtsStateChange({ speaking: false, synthesizing: false, text: '' });
        }
      } else {
        setTimeout(() => this.processTtsQueue(), 250);
      }
    }
  }

  playWavUrl(url) {
    return new Promise((resolve) => {
      try {
        const audio = new Audio(url);
        this.currentAudio = audio;
        audio.volume = this.ttsVolume;
        audio.onended = () => {
          this.currentAudio = null;
          resolve();
        };
        audio.onerror = () => {
          this.currentAudio = null;
          resolve();
        };
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            this.currentAudio = null;
            resolve();
          });
        }
      } catch (_) {
        resolve();
      }
    });
  }
}

window.InkAudioEngine = InkAudioEngine;
