/**
 * ============================================================================
 * MOTOR DE ÁUDIO IMERSIVO (NARRAÇÃO GEMINI 3.8 FLASH TTS + SFX + TRILHA AMBIENTE)
 * RESIDÊNCIA AURIFLAMA 9.0
 *
 * Funcionalidades:
 * 1. Reprodução sincronizada das faixas pt-BR geradas com Gemini 3.8 Flash TTS
 * 2. Pré-carregamento da próxima faixa para zero atraso entre cômodos
 * 3. Efeitos sonoros cinematográficos sutis via Web Audio API (whoosh, noite, móveis, glide)
 * 4. Trilha ambiente cálida (acordes Rhodes suaves em -26 dB com ducking automático na voz)
 * 5. Desbloqueio seguro de áudio no clique de "Começar Visita" (iOS Safari / Android Chrome)
 * ============================================================================
 */

export class TourAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.ambientGain = null;
    this.sfxGain = null;
    this.noiseBuffer = null;

    this.voiceEl = null;
    this.preloadEl = null;
    this.manifest = null;
    this.manifestLoaded = false;

    this.isMuted = false;
    this.isAmbientPlaying = false;
    this.ambientTimer = null;
    this.chordIndex = 0;

    this._onMuteChange = null;
    this._currentClipResolve = null;
  }

  /**
   * Carrega o manifesto de durações exatas gerado pelo pipeline Gemini TTS
   */
  async loadManifest() {
    if (this.manifestLoaded) return this.manifest;
    try {
      const resp = await fetch('assets/audio/narration/manifest.json?v=9.0');
      if (resp.ok) {
        this.manifest = await resp.json();
        this.manifestLoaded = true;
      }
    } catch (err) {
      console.warn('[TourAudio] Manifesto de narração não disponível:', err);
    }
    return this.manifest;
  }

  /**
   * Deve ser chamado sincronamente dentro de um gesto do usuário (ex: clique em "Começar Visita")
   * para liberar Web Audio + HTMLAudioElement no iOS/Android.
   */
  unlock() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx && !this.ctx) {
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.isMuted ? 0 : 1;
      this.masterGain.connect(this.ctx.destination);

      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = 0.0001;
      this.ambientGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.72;
      this.sfxGain.connect(this.masterGain);

      // Buffer reutilizável de ruído branco (1.5s) para whooshes suaves
      const sr = this.ctx.sampleRate;
      const len = Math.floor(sr * 1.5);
      this.noiseBuffer = this.ctx.createBuffer(1, len, sr);
      const ch = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = Math.random() * 2 - 1;
      }
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.voiceEl) {
      this.voiceEl = new Audio();
      this.voiceEl.preload = 'auto';
      this.voiceEl.playsInline = true;
      this.voiceEl.volume = this.isMuted ? 0 : 0.96;
    }

    if (!this.preloadEl) {
      this.preloadEl = new Audio();
      this.preloadEl.preload = 'auto';
    }
  }

  onMuteChange(cb) {
    this._onMuteChange = cb;
  }

  toggleMute() {
    this.setMuted(!this.isMuted);
    return this.isMuted;
  }

  setMuted(muted) {
    this.isMuted = Boolean(muted);
    if (this.voiceEl) {
      this.voiceEl.muted = this.isMuted;
      this.voiceEl.volume = this.isMuted ? 0 : 0.96;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.isMuted ? 0 : 1, now, 0.08);
    }
    if (typeof this._onMuteChange === 'function') {
      this._onMuteChange(this.isMuted);
    }
  }

  /**
   * Retorna a duração oficial da faixa em milissegundos (com fallback seguro)
   */
  getClipDurationMs(clipId, fallbackMs = 7000) {
    const info = this.manifest && this.manifest.clips && this.manifest.clips[clipId];
    if (info && typeof info.duration_s === 'number' && info.duration_s > 0.5) {
      return Math.round(info.duration_s * 1000);
    }
    return fallbackMs;
  }

  preloadClip(clipId) {
    if (!clipId || !this.preloadEl) return;
    const info = this.manifest && this.manifest.clips && this.manifest.clips[clipId];
    const src = info ? `${info.src}?v=9.0` : `assets/audio/narration/${clipId}.mp3?v=9.0`;
    if (this.preloadEl.dataset.clipId === clipId) return;
    this.preloadEl.dataset.clipId = clipId;
    this.preloadEl.src = src;
    try {
      this.preloadEl.load();
    } catch (_) {
      // ignora silenciosamente
    }
  }

  /**
   * Reproduz uma faixa de narração e aplica ducking suave na trilha ambiente
   */
  playNarration(clipId) {
    this.stopNarration();
    if (!clipId) return;

    this.unlock();
    const info = this.manifest && this.manifest.clips && this.manifest.clips[clipId];
    const src = info ? `${info.src}?v=9.0` : `assets/audio/narration/${clipId}.mp3?v=9.0`;

    this.voiceEl.src = src;
    this.voiceEl.currentTime = 0;
    this.voiceEl.muted = this.isMuted;
    this.voiceEl.volume = this.isMuted ? 0 : 0.96;

    this._duckAmbient(true);

    const onEndOrErr = () => {
      this._duckAmbient(false);
    };
    this.voiceEl.onended = onEndOrErr;
    this.voiceEl.onerror = onEndOrErr;

    const p = this.voiceEl.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        this._duckAmbient(false);
      });
    }
  }

  pauseNarration() {
    if (this.voiceEl && !this.voiceEl.paused) {
      try {
        this.voiceEl.pause();
      } catch (_) {
        // ignora
      }
    }
    this.stopAmbientBed();
  }

  resumeNarration() {
    this.unlock();
    this.startAmbientBed();
    if (this.voiceEl && this.voiceEl.src && this.voiceEl.paused && !this.voiceEl.ended) {
      this._duckAmbient(true);
      const p = this.voiceEl.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          this._duckAmbient(false);
        });
      }
    }
  }

  stopNarration() {
    if (this.voiceEl) {
      this.voiceEl.onended = null;
      this.voiceEl.onerror = null;
      try {
        this.voiceEl.pause();
        this.voiceEl.currentTime = 0;
      } catch (_) {
        // ignora
      }
    }
    this._duckAmbient(false);
  }

  // ==========================================================================
  // TRILHA AMBIENTE CÁLIDA (ACORDES RHODES SUAVES — Cmaj7 / Am7 / Fmaj7 / G6)
  // ==========================================================================
  startAmbientBed() {
    this.unlock();
    if (!this.ctx || this.isAmbientPlaying) return;
    this.isAmbientPlaying = true;
    this.chordIndex = 0;

    const now = this.ctx.currentTime;
    this.ambientGain.gain.cancelScheduledValues(now);
    this.ambientGain.gain.setValueAtTime(0.0001, now);
    this.ambientGain.gain.linearRampToValueAtTime(0.055, now + 1.4);

    this._scheduleChord();
    this.ambientTimer = setInterval(() => {
      if (this.isAmbientPlaying) this._scheduleChord();
    }, 4500);
  }

  stopAmbientBed() {
    this.isAmbientPlaying = false;
    if (this.ambientTimer) {
      clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
    if (this.ctx && this.ambientGain) {
      const now = this.ctx.currentTime;
      this.ambientGain.gain.cancelScheduledValues(now);
      this.ambientGain.gain.setTargetAtTime(0.0001, now, 0.25);
    }
  }

  _duckAmbient(isSpeaking) {
    if (!this.ctx || !this.ambientGain || !this.isAmbientPlaying) return;
    const now = this.ctx.currentTime;
    const target = isSpeaking ? 0.026 : 0.055;
    this.ambientGain.gain.cancelScheduledValues(now);
    this.ambientGain.gain.setTargetAtTime(target, now, 0.22);
  }

  _scheduleChord() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const chords = [
      [261.63, 329.63, 392.00, 493.88], // Cmaj7
      [220.00, 261.63, 329.63, 392.00], // Am7
      [174.61, 220.00, 261.63, 329.63], // Fmaj7
      [196.00, 246.94, 293.66, 329.63]  // G6
    ];
    const notes = chords[this.chordIndex % chords.length];
    this.chordIndex += 1;

    const now = this.ctx.currentTime;
    const dur = 4.8;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(860, now);
    filter.Q.value = 0.7;

    const chordGain = this.ctx.createGain();
    chordGain.gain.setValueAtTime(0.0001, now);
    chordGain.gain.linearRampToValueAtTime(0.24, now + 0.85);
    chordGain.gain.setValueAtTime(0.22, now + dur - 1.1);
    chordGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    filter.connect(chordGain);
    chordGain.connect(this.ambientGain);

    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((i - 1.5) * 3.5, now);

      const g = this.ctx.createGain();
      g.gain.value = i === 0 ? 0.34 : 0.18;
      osc.connect(g);
      g.connect(filter);

      osc.start(now);
      osc.stop(now + dur + 0.05);
    });
  }

  // ==========================================================================
  // EFEITOS SONOROS CINEMATOGRÁFICOS (WEB AUDIO API)
  // ==========================================================================

  /**
   * Whoosh aéreo suave no mergulho 360° -> Maquete 3D
   */
  playDiveWhoosh() {
    this.unlock();
    if (!this.ctx || !this.noiseBuffer || this.isMuted) return;
    const now = this.ctx.currentTime;
    const dur = 0.95;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(920, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.28);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + dur + 0.05);
  }

  /**
   * Brilho harmônico quente quando a Fachada Principal ativa o Modo Noite
   */
  playNightChime() {
    this.unlock();
    if (!this.ctx || this.isMuted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.50]; // C5 - E5 - G5 - C6

    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.075;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.085 - idx * 0.012, t0 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.35);

      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t0);
      osc.stop(t0 + 1.4);
    });
  }

  /**
   * Toque cristalino sutil quando os móveis surgem no cômodo (Vazio -> Mobiliado)
   */
  playFurnitureReveal() {
    this.unlock();
    if (!this.ctx || this.isMuted) return;
    const now = this.ctx.currentTime;
    const notes = [587.33, 880.0]; // D5 -> A5

    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.07;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, t0);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.075, t0 + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.42);

      osc.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      osc.start(t0);
      osc.stop(t0 + 0.46);
    });
  }

  /**
   * Brisa suave na passagem de câmera entre cômodos
   */
  playRoomGlide() {
    this.unlock();
    if (!this.ctx || !this.noiseBuffer || this.isMuted) return;
    const now = this.ctx.currentTime;
    const dur = 0.34;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(760, now + dur * 0.5);
    filter.frequency.exponentialRampToValueAtTime(340, now + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.055, now + dur * 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + dur + 0.04);
  }

  /**
   * Acorde suave de encerramento ao concluir o tour guiado
   */
  playOutroChime() {
    this.unlock();
    if (!this.ctx || this.isMuted) return;
    const now = this.ctx.currentTime;
    const notes = [392.00, 493.88, 587.33, 783.99]; // G4 - B4 - D5 - G5

    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.09;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.07, t0 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.5);

      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t0);
      osc.stop(t0 + 1.55);
    });
  }

  stopAll() {
    this.stopNarration();
    this.stopAmbientBed();
  }
}
