/**
 * ============================================================================
 * PLAYER DE VÍDEO CINEMATOGRÁFICO & TOUR CONTÍNUO - RESIDÊNCIA AURIFLAMA 6.0
 *
 * Funcionalidades:
 * 1. Seek/Scrubbing 100% confiável (com detecção automática de HTTP 206 Range
 *    e fallback automático para Blob local quando o servidor não suporta Range —
 *    nunca mais volta ao 00:00 ao pausar ou pular o tempo!).
 * 2. Controles completos e acessíveis (slider nativo <input type="range">,
 *    Voltar -5s / Avançar +5s, Velocidade 0.5x a 2x, Play/Pause clicando na tela,
 *    Tela Cheia e atalhos de teclado).
 * 3. Playlist Contínua de todos os ambientes da casa com auto-avanço suave
 *    (ideal para o comprador assistir ao tour completo como um filme!).
 * 4. Descarte estrito de memória (revoga ObjectURL e limpa buffers ao sair).
 * ============================================================================
 */

import * as THREE from 'three';

export class VideoPlayerManager {
  /**
   * @param {HTMLElement} wrapperElement Contêiner principal do player
   * @param {Object} videosConfig Dicionário de vídeos configurados em config.js
   * @param {Function} onReturn Callback para voltar ao estado anterior
   * @param {Object} options Opções extras (playlist, onVideoChange)
   */
  constructor(wrapperElement, videosConfig, onReturn, options = {}) {
    this.wrapper = wrapperElement;
    this.videosConfig = videosConfig;
    this.onReturn = onReturn;
    this.playlist = options.playlist || [];
    this.onVideoChange = options.onVideoChange || (() => {});

    this.currentVideoElement = null;
    this.currentIframeElement = null;
    this.currentPano = null;
    this.currentObjectUrl = null;
    this.currentVideoId = null;
    this.loadAbortController = null;
    this.loadSequence = 0;

    // Estado de reprodução (velocidade padrão 1.5x para ritmo fluido e dinâmico!)
    this.isScrubbing = false;
    this.playbackRates = [1.5, 1, 1.25, 2, 0.75];
    this.playbackRateIndex = 0;
    this.playbackRate = 1.5;
    this.autoAdvance = true;
    this.autoAdvanceTimer = null;
    this.serverSupportsRange = null; // Cache por sessão

    // Trilha sonora instrumental contínua (loop suave na Aba 3 — pausa automaticamente no YouTube ou ao sair!)
    this.bgmMuted = false;
    this.bgmAudio = new Audio('assets/audio/trilha_galeria.mp3?v=9.3');
    this.bgmAudio.loop = true;
    this.bgmAudio.preload = 'auto';
    this.bgmAudio.volume = 0.28;

    // Elementos de Interface do Player
    this.stateSectionEl = document.getElementById('state-video');
    this.titleEl = document.getElementById('video-current-title');
    this.categoryEl = document.getElementById('video-current-category');
    this.counterEl = document.getElementById('video-playlist-counter');
    this.seekSliderEl = document.getElementById('video-seek-slider');
    this.timeDisplayEl = document.getElementById('video-time-display');
    this.playBtnEl = document.getElementById('player-play-btn');
    this.rewindBtnEl = document.getElementById('player-rewind-btn');
    this.forwardBtnEl = document.getElementById('player-forward-btn');
    this.speedBtnEl = document.getElementById('player-speed-btn');
    this.muteBtnEl = document.getElementById('player-mute-btn');
    this.fullscreenBtnEl = document.getElementById('player-fullscreen-btn');
    this.autoAdvanceBtnEl = document.getElementById('player-autoplay-btn');
    this.prevVideoBtnEl = document.getElementById('player-prev-video');
    this.nextVideoBtnEl = document.getElementById('player-next-video');
    this.playlistRailEl = document.getElementById('video-playlist-rail');
    this.bufferingEl = document.getElementById('video-buffering-overlay');
    this.backBtnEl = document.getElementById('btn-return-facade');
    this.bottomControlsEl = document.querySelector('.video-bottom-controls');
    this.centerFeedbackEl = document.getElementById('video-center-feedback');
    this.upNextBannerEl = document.getElementById('video-upnext-banner');
    this.upNextLabelEl = document.getElementById('video-upnext-label');
    this.upNextNowBtnEl = document.getElementById('video-upnext-now');
    this.upNextCancelBtnEl = document.getElementById('video-upnext-cancel');

    this._onKeyDownBound = this._onKeyDown.bind(this);
    this._renderPlaylistRail();
    this._bindControls();
  }

  _renderPlaylistRail() {
    if (!this.playlistRailEl || !this.playlist.length) return;
    this.playlistRailEl.innerHTML = '';

    this.playlist.forEach((item, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'video-playlist-pill';
      btn.dataset.videoId = item.id;
      btn.innerHTML = `<span class="playlist-pill-num">${index + 1}</span><span>${item.shortLabel}</span>`;
      btn.addEventListener('click', () => {
        this._cancelAutoAdvance();
        this.loadAndPlay(item.id);
      });
      this.playlistRailEl.appendChild(btn);
    });
  }

  _updatePlaylistUI(videoId) {
    const idx = this.playlist.findIndex((p) => p.id === videoId);
    if (this.counterEl) {
      if (idx >= 0) {
        this.counterEl.textContent = `Vídeo ${idx + 1} de ${this.playlist.length}`;
        this.counterEl.style.display = 'inline-flex';
      } else {
        this.counterEl.style.display = 'none';
      }
    }

    if (this.playlistRailEl) {
      this.playlistRailEl.querySelectorAll('.video-playlist-pill').forEach((pill) => {
        const active = pill.dataset.videoId === videoId;
        pill.classList.toggle('is-active', active);
        if (active) {
          pill.setAttribute('aria-current', 'true');
          pill.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        } else {
          pill.removeAttribute('aria-current');
        }
      });
    }
  }

  _bindControls() {
    // Botão Voltar
    if (this.backBtnEl) {
      this.backBtnEl.addEventListener('click', () => {
        this.unloadVideo();
        if (typeof this.onReturn === 'function') {
          this.onReturn();
        }
      });
    }

    // Play / Pause
    if (this.playBtnEl) {
      this.playBtnEl.addEventListener('click', () => this.togglePlayPause());
    }

    // Clique direto na área do vídeo alterna Play / Pause
    if (this.wrapper) {
      this.wrapper.addEventListener('click', (e) => {
        if (!this.currentVideoElement) return;
        if (e.target && e.target.closest && e.target.closest('button, input, iframe')) return;
        this.togglePlayPause(true);
      });
    }

    // Voltar 5 segundos / Avançar 5 segundos
    if (this.rewindBtnEl) {
      this.rewindBtnEl.addEventListener('click', () => this.seekBy(-5));
    }
    if (this.forwardBtnEl) {
      this.forwardBtnEl.addEventListener('click', () => this.seekBy(5));
    }

    // Controle de Velocidade (1x -> 1.25x -> 1.5x -> 2x -> 0.5x -> 0.75x)
    if (this.speedBtnEl) {
      this.speedBtnEl.addEventListener('click', () => {
        this.playbackRateIndex = (this.playbackRateIndex + 1) % this.playbackRates.length;
        this.playbackRate = this.playbackRates[this.playbackRateIndex];
        if (this.currentVideoElement) {
          this.currentVideoElement.playbackRate = this.playbackRate;
        }
        this._updateSpeedLabel();
        this._flashFeedback(`${this.playbackRate}x`);
      });
      this._updateSpeedLabel();
    }

    // Mute / Unmute (controla trilha sonora + áudio de vídeos MP4 com trilha própria)
    if (this.muteBtnEl) {
      this.muteBtnEl.addEventListener('click', () => {
        this.bgmMuted = !this.bgmMuted;
        if (this.currentVideoElement && this.currentVideoData && this.currentVideoData.hasOwnAudio) {
          this.currentVideoElement.muted = this.bgmMuted;
        } else if (this.bgmAudio) {
          this.bgmAudio.muted = this.bgmMuted;
          if (!this.bgmMuted && !this.currentIframeElement && this.bgmAudio.paused) {
            this.bgmAudio.play().catch(() => {});
          }
        }
        this._updateMuteButtonIcon(this.bgmMuted);
      });
      this._updateMuteButtonIcon(this.bgmMuted);
    }

    // Tela Cheia
    if (this.fullscreenBtnEl) {
      this.fullscreenBtnEl.addEventListener('click', () => this._toggleFullscreen());
    }

    // Auto-Avançar Playlist (Tour Contínuo)
    if (this.autoAdvanceBtnEl) {
      this.autoAdvanceBtnEl.addEventListener('click', () => {
        this.autoAdvance = !this.autoAdvance;
        if (!this.autoAdvance) this._cancelAutoAdvance();
        this._updateAutoAdvanceBtn();
      });
      this._updateAutoAdvanceBtn();
    }

    // Vídeo Anterior / Próximo Vídeo
    if (this.prevVideoBtnEl) {
      this.prevVideoBtnEl.addEventListener('click', () => this.stepPlaylist(-1));
    }
    if (this.nextVideoBtnEl) {
      this.nextVideoBtnEl.addEventListener('click', () => this.stepPlaylist(1));
    }

    // Banner "A seguir..."
    if (this.upNextNowBtnEl) {
      this.upNextNowBtnEl.addEventListener('click', () => {
        this._cancelAutoAdvance();
        this.stepPlaylist(1);
      });
    }
    if (this.upNextCancelBtnEl) {
      this.upNextCancelBtnEl.addEventListener('click', () => this._cancelAutoAdvance());
    }

    // Slider nativo de linha do tempo (<input type="range">)
    if (this.seekSliderEl) {
      const startScrub = () => {
        this.isScrubbing = true;
        this._cancelAutoAdvance();
      };
      const endScrub = () => {
        if (!this.isScrubbing) return;
        this.isScrubbing = false;
        if (this.currentVideoElement && isFinite(this.currentVideoElement.duration)) {
          const targetTime = parseFloat(this.seekSliderEl.value);
          if (isFinite(targetTime)) {
            this.currentVideoElement.currentTime = Math.max(0, Math.min(this.currentVideoElement.duration, targetTime));
          }
        }
      };

      this.seekSliderEl.addEventListener('pointerdown', startScrub);
      this.seekSliderEl.addEventListener('touchstart', startScrub, { passive: true });
      this.seekSliderEl.addEventListener('input', () => {
        this._syncSliderCss();
        if (!this.currentVideoElement || !isFinite(this.currentVideoElement.duration)) return;
        const targetTime = parseFloat(this.seekSliderEl.value);
        if (isFinite(targetTime)) {
          this.currentVideoElement.currentTime = Math.max(0, Math.min(this.currentVideoElement.duration, targetTime));
          this._updateTimeText(targetTime, this.currentVideoElement.duration);
        }
      });
      this.seekSliderEl.addEventListener('change', endScrub);
      this.seekSliderEl.addEventListener('pointerup', endScrub);
      this.seekSliderEl.addEventListener('touchend', endScrub);
    }

    // Atalhos de teclado quando o player estiver aberto
    window.addEventListener('keydown', this._onKeyDownBound);
  }

  _onKeyDown(e) {
    if (!this.stateSectionEl || !this.stateSectionEl.classList.contains('is-active')) return;
    if (!this.currentVideoElement) return;
    if (e.target && e.target.tagName === 'INPUT') return;

    if (e.code === 'Space' || e.key === 'k' || e.key === 'K') {
      e.preventDefault();
      this.togglePlayPause(true);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      this.seekBy(-5);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      this.seekBy(5);
    } else if (e.key === 'm' || e.key === 'M') {
      e.preventDefault();
      this.bgmMuted = !this.bgmMuted;
      if (this.currentVideoElement && this.currentVideoData && this.currentVideoData.hasOwnAudio) {
        this.currentVideoElement.muted = this.bgmMuted;
      } else if (this.bgmAudio) {
        this.bgmAudio.muted = this.bgmMuted;
      }
      this._updateMuteButtonIcon(this.bgmMuted);
    } else if (e.key === 'f' || e.key === 'F') {
      e.preventDefault();
      this._toggleFullscreen();
    }
  }

  togglePlayPause(showFlash = false) {
    if (!this.currentVideoElement) return;
    this._cancelAutoAdvance();

    if (this.currentVideoElement.paused || this.currentVideoElement.ended) {
      if (this.currentVideoElement.ended) {
        this.currentVideoElement.currentTime = 0;
      }
      this.currentVideoElement.playbackRate = this.playbackRate;
      this.currentVideoElement.play().catch(() => {});
      if (!(this.currentVideoData && this.currentVideoData.hasOwnAudio)) {
        this._syncSoundtrack(true);
      }
      if (showFlash) this._flashFeedback('▶');
    } else {
      // Pausa mantendo EXATAMENTE o tempo atual (jamais recarrega ou reseta!)
      this.currentVideoElement.pause();
      if (this.bgmAudio && !this.bgmAudio.paused) this.bgmAudio.pause();
      if (showFlash) this._flashFeedback('❚❚');
    }
  }

  seekBy(deltaSeconds) {
    if (!this.currentVideoElement || !isFinite(this.currentVideoElement.duration)) return;
    this._cancelAutoAdvance();
    const target = Math.max(
      0,
      Math.min(this.currentVideoElement.duration - 0.05, this.currentVideoElement.currentTime + deltaSeconds)
    );
    this.currentVideoElement.currentTime = target;
    this._syncSliderFromVideo();
    this._flashFeedback(deltaSeconds > 0 ? `+${deltaSeconds}s` : `${deltaSeconds}s`);
  }

  stepPlaylist(delta) {
    if (!this.playlist.length) return;
    this._cancelAutoAdvance();
    const idx = this.playlist.findIndex((p) => p.id === this.currentVideoId);
    const baseIdx = idx >= 0 ? idx : 0;
    const nextIdx = (baseIdx + delta + this.playlist.length) % this.playlist.length;
    this.loadAndPlay(this.playlist[nextIdx].id);
  }

  _extractYouTubeId(url) {
    if (!url || typeof url !== 'string') return null;
    const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([\w-]{11})/);
    return match ? match[1] : null;
  }

  /**
   * Detecta se o servidor HTTP suporta HTTP 206 Partial Content (Accept-Ranges: bytes).
   * Caso não suporte (ex.: servidor Python simples antigo), baixa o MP4 para um Blob
   * em memória garantindo seek, pausa e controle de velocidade 100% instantâneos.
   */
  async _resolvePlayableUrl(videoSrc, signal) {
    if (this.serverSupportsRange === true) {
      return { url: videoSrc, isBlob: false };
    }

    try {
      const probe = await fetch(videoSrc, {
        method: 'GET',
        headers: { Range: 'bytes=0-1' },
        signal
      });
      const acceptRanges = (probe.headers.get('Accept-Ranges') || '').toLowerCase();
      if (probe.status === 206 || acceptRanges === 'bytes') {
        this.serverSupportsRange = true;
        // Cancela corpo da sonda imediatamente
        if (probe.body && typeof probe.body.cancel === 'function') {
          probe.body.cancel().catch(() => {});
        }
        return { url: videoSrc, isBlob: false };
      }

      // Servidor retornou 200 completo (sem suporte a Range): aproveita a resposta como Blob!
      this.serverSupportsRange = false;
      console.log('[VideoPlayer] Servidor sem HTTP 206 detectado — usando buffer Blob local para seek instantâneo.');
      const blob = await probe.blob();
      const objUrl = URL.createObjectURL(blob);
      return { url: objUrl, isBlob: true };
    } catch (err) {
      if (err && err.name === 'AbortError') throw err;
      return { url: videoSrc, isBlob: false };
    }
  }

  _syncSoundtrack(shouldPlay) {
    if (!this.bgmAudio) return;
    this.bgmAudio.muted = this.bgmMuted;
    if (shouldPlay && !this.bgmMuted) {
      if (this.bgmAudio.paused) {
        this.bgmAudio.play().catch(() => {});
      }
    } else if (!shouldPlay) {
      if (!this.bgmAudio.paused) {
        this.bgmAudio.pause();
      }
    }
  }

  _mountPano360(videoData) {
    if (this.stateSectionEl) {
      this.stateSectionEl.classList.remove('is-youtube-mode');
      this.stateSectionEl.classList.add('is-pano360-mode');
    }
    if (this.bottomControlsEl) this.bottomControlsEl.style.display = 'flex';
    this._showBuffering(true);
    this._syncSoundtrack(true);
    this._updateMuteButtonIcon(this.bgmMuted);

    const host = document.createElement('div');
    host.className = 'video-pano360-host';

    const hint = document.createElement('div');
    hint.className = 'video-pano360-hint';
    hint.innerHTML = '<span>360° Interativo • Arraste para explorar a varanda</span>';
    host.appendChild(hint);

    this.wrapper.appendChild(host);

    const w = this.wrapper.clientWidth || window.innerWidth;
    const h = this.wrapper.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    const isMobile = w <= 768;
    const camera = new THREE.PerspectiveCamera(isMobile ? 84 : 74, w / Math.max(1, h), 0.1, 1000);
    camera.position.set(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);

    const geo = new THREE.SphereGeometry(500, 64, 40);
    geo.scale(-1, 1, 1);

    const state = {
      host,
      scene,
      camera,
      renderer,
      mesh: null,
      texture: null,
      yaw: videoData.initialYaw ?? 180,
      pitch: videoData.initialPitch ?? -2,
      targetYaw: videoData.initialYaw ?? 180,
      targetPitch: videoData.initialPitch ?? -2,
      isDown: false,
      lastX: 0,
      lastY: 0,
      autoRotate: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      rafId: null,
      disposed: false
    };

    const onDown = (e) => {
      if (e.target && e.target.closest && e.target.closest('button, a')) return;
      state.isDown = true;
      state.autoRotate = false;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      hint.classList.add('is-faded');
    };
    const onMove = (e) => {
      if (!state.isDown) return;
      const dx = e.clientX - state.lastX;
      const dy = e.clientY - state.lastY;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      state.targetYaw -= dx * 0.24;
      state.targetPitch = Math.max(-68, Math.min(68, state.targetPitch + dy * 0.22));
    };
    const onUp = () => { state.isDown = false; };
    const onWheel = (e) => {
      e.preventDefault();
      camera.fov = Math.max(42, Math.min(102, camera.fov + e.deltaY * 0.04));
      camera.updateProjectionMatrix();
    };
    const onResize = () => {
      if (state.disposed) return;
      const nw = this.wrapper.clientWidth || window.innerWidth;
      const nh = this.wrapper.clientHeight || window.innerHeight;
      camera.aspect = nw / Math.max(1, nh);
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };

    host.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('pointercancel', onUp, { passive: true });
    host.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('resize', onResize);

    state.cleanup = () => {
      state.disposed = true;
      if (state.rafId) cancelAnimationFrame(state.rafId);
      host.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      host.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      if (state.mesh) {
        if (state.mesh.geometry) state.mesh.geometry.dispose();
        if (state.mesh.material) {
          if (state.mesh.material.map) state.mesh.material.map.dispose();
          state.mesh.material.dispose();
        }
      }
      renderer.dispose();
      if (host.parentNode) host.parentNode.removeChild(host);
    };

    this.currentPano = state;

    const loader = new THREE.TextureLoader();
    loader.load(
      videoData.src,
      (tex) => {
        if (state.disposed) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        state.texture = tex;
        state.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex }));
        scene.add(state.mesh);
        this._showBuffering(false);
      },
      undefined,
      () => {
        this._showBuffering(false);
      }
    );

    const loop = () => {
      if (state.disposed) return;
      state.rafId = requestAnimationFrame(loop);
      if (state.autoRotate && !state.isDown) {
        state.targetYaw += 0.045;
      }
      state.yaw += (state.targetYaw - state.yaw) * 0.09;
      state.pitch += (state.targetPitch - state.pitch) * 0.09;
      const phi = THREE.MathUtils.degToRad(90 - state.pitch);
      const theta = THREE.MathUtils.degToRad(state.yaw);
      camera.lookAt(
        500 * Math.sin(phi) * Math.cos(theta),
        500 * Math.cos(phi),
        500 * Math.sin(phi) * Math.sin(theta)
      );
      renderer.render(scene, camera);
    };
    state.rafId = requestAnimationFrame(loop);
  }

  /**
   * Carrega sob demanda e inicia a reprodução do vídeo ou panorama 360°
   * @param {string} videoId Chave do vídeo em config.js
   */
  async loadAndPlay(videoId) {
    const videoData = this.videosConfig[videoId];
    if (!videoData) {
      console.error(`[VideoPlayer] ID de vídeo não encontrado na configuração: ${videoId}`);
      return;
    }

    this._cancelAutoAdvance();
    // Mantém a trilha sonora fluindo sem reiniciar ao trocar entre itens MP4/360°
    this.unloadVideo(false);

    const mySeq = ++this.loadSequence;
    this.currentVideoId = videoId;
    this.currentVideoData = videoData;
    this.onVideoChange(videoId, videoData);

    // Aplica velocidade padrão do vídeo (1x para filmes editados como Drone Laguna, 1.5x para apresentações de cômodos)
    const targetRate = typeof videoData.defaultRate === 'number' ? videoData.defaultRate : 1.5;
    const rateIdx = this.playbackRates.indexOf(targetRate);
    this.playbackRate = targetRate;
    this.playbackRateIndex = rateIdx >= 0 ? rateIdx : 0;
    this._updateSpeedLabel();

    // 1. Atualiza metadados e playlist
    if (this.titleEl) this.titleEl.textContent = videoData.title;
    if (this.categoryEl) this.categoryEl.textContent = videoData.category;
    this._updatePlaylistUI(videoId);
    this._resetSlider();

    // CASO 0: PANORAMA 360° INTERATIVO (VARANDA 360° TRATADA!)
    if (videoData.type === 'pano360') {
      this._mountPano360(videoData);
      return;
    }

    let videoSrc = (videoData.src || '').trim();
    if (videoSrc.includes('[')) {
      videoSrc = videoSrc.replace(/\[|\]/g, '');
    }

    const youtubeId = this._extractYouTubeId(videoSrc);

    // CASO A: YOUTUBE EMBED (pausa trilha de fundo para não conflitar com áudio do YouTube!)
    if (youtubeId) {
      if (this.stateSectionEl) {
        this.stateSectionEl.classList.remove('is-pano360-mode');
        this.stateSectionEl.classList.add('is-youtube-mode');
      }
      if (this.bottomControlsEl) this.bottomControlsEl.style.display = 'flex';
      this._syncSoundtrack(false);
      this._showBuffering(false);

      const iframe = document.createElement('iframe');
      iframe.className = 'video-stream-element video-stream-iframe';
      iframe.src = `https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&rel=0&modestbranding=1&playsinline=1&enablejsapi=1`;
      iframe.title = videoData.title || 'Vídeo do Imóvel';
      iframe.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share');
      iframe.setAttribute('allowfullscreen', 'true');
      iframe.setAttribute('frameborder', '0');

      this.wrapper.appendChild(iframe);
      this.currentIframeElement = iframe;
      return;
    }

    // CASO B: MP4 LOCAL / HOSTED COM CONTROLES COMPLETOS
    if (this.stateSectionEl) {
      this.stateSectionEl.classList.remove('is-youtube-mode', 'is-pano360-mode');
    }
    if (this.bottomControlsEl) this.bottomControlsEl.style.display = 'flex';
    const hasOwnAudio = Boolean(videoData.hasOwnAudio);
    this._syncSoundtrack(!hasOwnAudio);
    this._showBuffering(true);

    this.loadAbortController = new AbortController();
    let resolved;
    try {
      resolved = await this._resolvePlayableUrl(videoSrc, this.loadAbortController.signal);
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      resolved = { url: videoSrc, isBlob: false };
    }

    // Aborta se o usuário já trocou de vídeo ou saiu do player
    if (mySeq !== this.loadSequence) {
      if (resolved.isBlob) URL.revokeObjectURL(resolved.url);
      return;
    }

    if (resolved.isBlob) {
      this.currentObjectUrl = resolved.url;
    }

    const video = document.createElement('video');
    video.className = 'video-stream-element';
    video.setAttribute('playsinline', 'true');
    video.setAttribute('webkit-playsinline', 'true');
    video.setAttribute('preload', 'auto');
    video.muted = hasOwnAudio ? this.bgmMuted : true;
    video.loop = false; // Permite auto-avanço limpo para o próximo cômodo!

    video.addEventListener('loadedmetadata', () => {
      video.playbackRate = this.playbackRate;
      this._syncSliderFromVideo();
    });

    video.addEventListener('waiting', () => this._showBuffering(true));
    video.addEventListener('canplay', () => this._showBuffering(false));
    video.addEventListener('playing', () => {
      video.playbackRate = this.playbackRate;
      this._showBuffering(false);
      this._updatePlayButtonIcon(false);
    });
    video.addEventListener('pause', () => {
      this._updatePlayButtonIcon(true);
    });

    video.addEventListener('timeupdate', () => {
      if (this.isScrubbing) return;
      this._syncSliderFromVideo();
    });

    video.addEventListener('ended', () => {
      this._updatePlayButtonIcon(true);
      this._syncSliderFromVideo();
      this._handleVideoEnded();
    });

    video.addEventListener('error', (e) => {
      if (mySeq !== this.loadSequence) return;
      console.warn(`[VideoPlayer] Erro ao carregar arquivo [${videoData.src}]. Usando fallback.`, e);
      this._handleVideoFallback(video, videoData);
    });

    video.src = resolved.url;
    this.wrapper.appendChild(video);
    this.currentVideoElement = video;

    const playPromise = video.play();
    if (playPromise !== undefined) {
      playPromise
        .then(() => {
          video.playbackRate = this.playbackRate;
          this._showBuffering(false);
        })
        .catch(() => {
          this._showBuffering(false);
          this._updatePlayButtonIcon(true);
        });
    }

    this._updateMuteButtonIcon(this.bgmMuted);
  }

  _handleVideoEnded() {
    if (!this.autoAdvance || !this.playlist.length) return;
    const idx = this.playlist.findIndex((p) => p.id === this.currentVideoId);
    if (idx < 0) return;

    const nextIdx = (idx + 1) % this.playlist.length;
    const nextItem = this.playlist[nextIdx];
    const nextData = this.videosConfig[nextItem.id];
    const nextName = nextData ? nextData.title : nextItem.shortLabel;

    if (this.upNextBannerEl && this.upNextLabelEl) {
      this.upNextLabelEl.textContent = `A seguir: ${nextName}`;
      this.upNextBannerEl.classList.add('is-visible');
    }

    this._cancelAutoAdvance(false);
    this.autoAdvanceTimer = setTimeout(() => {
      if (this.upNextBannerEl) this.upNextBannerEl.classList.remove('is-visible');
      this.loadAndPlay(nextItem.id);
    }, 2400);
  }

  _cancelAutoAdvance(hideBanner = true) {
    if (this.autoAdvanceTimer) {
      clearTimeout(this.autoAdvanceTimer);
      this.autoAdvanceTimer = null;
    }
    if (hideBanner && this.upNextBannerEl) {
      this.upNextBannerEl.classList.remove('is-visible');
    }
  }

  _resetSlider() {
    if (this.seekSliderEl) {
      this.seekSliderEl.min = '0';
      this.seekSliderEl.max = '100';
      this.seekSliderEl.value = '0';
      this.seekSliderEl.setAttribute('aria-valuetext', '00:00 de 00:00');
      this._syncSliderCss();
    }
    this._updateTimeText(0, 0);
  }

  _syncSliderFromVideo() {
    const v = this.currentVideoElement;
    if (!v || !isFinite(v.duration) || v.duration <= 0) return;

    if (this.seekSliderEl) {
      this.seekSliderEl.min = '0';
      this.seekSliderEl.max = String(v.duration);
      this.seekSliderEl.value = String(v.currentTime);
      this.seekSliderEl.setAttribute(
        'aria-valuetext',
        `${this._formatTime(v.currentTime)} de ${this._formatTime(v.duration)}`
      );
      this._syncSliderCss();
    }
    this._updateTimeText(v.currentTime, v.duration);
  }

  _syncSliderCss() {
    if (!this.seekSliderEl) return;
    const min = this.seekSliderEl.min || '0';
    const max = this.seekSliderEl.max || '100';
    const val = this.seekSliderEl.value || '0';
    this.seekSliderEl.style.setProperty('--attr-min', min);
    this.seekSliderEl.style.setProperty('--attr-max', max);
    this.seekSliderEl.style.setProperty('--control-value', val);
  }

  _updateTimeText(current, duration) {
    if (this.timeDisplayEl) {
      this.timeDisplayEl.textContent = `${this._formatTime(current)} / ${this._formatTime(duration)}`;
    }
  }

  _updateSpeedLabel() {
    if (this.speedBtnEl) {
      const label = `${this.playbackRate}x`;
      this.speedBtnEl.textContent = label;
      this.speedBtnEl.setAttribute('aria-label', `Velocidade de reprodução: ${label}. Clique para alterar`);
      this.speedBtnEl.classList.toggle('is-active', this.playbackRate !== 1);
    }
  }

  _updateAutoAdvanceBtn() {
    if (!this.autoAdvanceBtnEl) return;
    this.autoAdvanceBtnEl.classList.toggle('is-active', this.autoAdvance);
    this.autoAdvanceBtnEl.setAttribute('aria-pressed', String(this.autoAdvance));
    const lbl = this.autoAdvanceBtnEl.querySelector('span');
    if (lbl) lbl.textContent = this.autoAdvance ? 'Auto: Ligado' : 'Auto: Pausado';
  }

  _toggleFullscreen() {
    const target = this.stateSectionEl || document.documentElement;
    if (!document.fullscreenElement) {
      if (target.requestFullscreen) target.requestFullscreen().catch(() => {});
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }

  _flashFeedback(text) {
    if (!this.centerFeedbackEl) return;
    this.centerFeedbackEl.textContent = text;
    this.centerFeedbackEl.classList.remove('is-visible');
    void this.centerFeedbackEl.offsetWidth;
    this.centerFeedbackEl.classList.add('is-visible');
    clearTimeout(this._flashTimer);
    this._flashTimer = setTimeout(() => {
      this.centerFeedbackEl.classList.remove('is-visible');
    }, 650);
  }

  _handleVideoFallback(video, videoData) {
    import('./media-fallback.js').then(({ createSimulatedVideoCanvasStream }) => {
      try {
        const stream = createSimulatedVideoCanvasStream(videoData.title, videoData.category);
        video.removeAttribute('src');
        video.srcObject = stream;
        video.play();
        this._showBuffering(false);
      } catch (err) {
        console.error('Falha ao instanciar stream de vídeo simulado:', err);
      }
    });
  }

  /**
   * DESCARTE CRÍTICO DE MEMÓRIA (GPU VRAM / ObjectURL / AbortController / Pano360)
   * @param {boolean} stopMusic Se true (ao sair da aba), pausa e reinicia a trilha sonora
   */
  unloadVideo(stopMusic = true) {
    this.loadSequence++;
    this._cancelAutoAdvance();

    if (stopMusic && this.bgmAudio) {
      try {
        this.bgmAudio.pause();
        this.bgmAudio.currentTime = 0;
      } catch (_) { /* noop */ }
    }

    if (this.currentPano) {
      try {
        this.currentPano.cleanup();
      } catch (_) { /* noop */ }
      this.currentPano = null;
    }

    if (this.loadAbortController) {
      this.loadAbortController.abort();
      this.loadAbortController = null;
    }

    if (this.currentIframeElement) {
      try {
        this.currentIframeElement.src = 'about:blank';
        if (this.currentIframeElement.parentNode) {
          this.currentIframeElement.parentNode.removeChild(this.currentIframeElement);
        }
      } catch (err) { /* noop */ }
      this.currentIframeElement = null;
    }

    if (this.currentVideoElement) {
      try {
        this.currentVideoElement.pause();
        this.currentVideoElement.removeAttribute('src');
        if (this.currentVideoElement.srcObject) {
          this.currentVideoElement.srcObject = null;
        }
        this.currentVideoElement.load();
        if (this.currentVideoElement.parentNode) {
          this.currentVideoElement.parentNode.removeChild(this.currentVideoElement);
        }
      } catch (err) { /* noop */ }
      this.currentVideoElement = null;
    }

    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }

    if (this.stateSectionEl) {
      this.stateSectionEl.classList.remove('is-youtube-mode', 'is-pano360-mode');
    }
    if (this.bottomControlsEl) {
      this.bottomControlsEl.style.display = 'flex';
    }
    this._showBuffering(false);
  }

  _showBuffering(show) {
    if (this.bufferingEl) {
      this.bufferingEl.classList.toggle('is-active', show);
    }
  }

  _updatePlayButtonIcon(isPaused) {
    if (!this.playBtnEl) return;
    this.playBtnEl.setAttribute('aria-label', isPaused ? 'Reproduzir vídeo' : 'Pausar vídeo');
    this.playBtnEl.innerHTML = isPaused
      ? `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 3 20 12 6 21 6 3"/></svg>`
      : `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`;
  }

  _updateMuteButtonIcon(isMuted) {
    if (!this.muteBtnEl) return;
    this.muteBtnEl.setAttribute('aria-pressed', String(isMuted));
    this.muteBtnEl.setAttribute('aria-label', isMuted ? 'Ativar som' : 'Silenciar som');
    this.muteBtnEl.innerHTML = isMuted
      ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`
      : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>`;
  }

  _formatTime(seconds) {
    if (!isFinite(seconds) || seconds < 0) return '00:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
}
