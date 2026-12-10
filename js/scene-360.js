/**
 * ============================================================================
 * SCENE 360 AÉREA CINEMATOGRÁFICA - RESIDÊNCIA AURIFLAMA 8.1
 *
 * Funcionalidades:
 * 1. Abertura aérea limpa sobre a casa e lote (sem distorção Little Planet)
 * 2. Giro suave + elevação da câmera até a vista panorâmica da cidade/Poliesportivo
 * 3. Rotação leve contínua enquanto aguarda o usuário clicar em "Começar Visita"
 * 4. Mergulho calibrado sobre a casa alinhado ao ângulo e escala exatos da Maquete 3D
 * 5. Controles inerciais de toque, arrasto por mouse, zoom por roda e pausa de GPU
 * ============================================================================
 */

import * as THREE from 'three';

export class Scene360 {
  /**
   * @param {HTMLElement} containerElement Contêiner DOM onde o canvas será inserido
   * @param {Object} config Configurações de câmera e caminhos de mídia
   * @param {Function} onIntroComplete Callback executado ao concluir o movimento inicial
   */
  constructor(containerElement, config, onIntroComplete, onTextureReady) {
    this.container = containerElement;
    this.config = config;
    this.onIntroComplete = onIntroComplete;
    this.onTextureReady = onTextureReady;

    const camCfg = config.camera360 || {};
    this.isMobile = window.innerWidth <= 768;

    // Parâmetros calibrados das 3 posições-chave da foto 360° aérea
    this.introStartYaw = camCfg.introStartYaw ?? 12;
    this.introStartPitch = camCfg.introStartPitch ?? -82;
    this.introStartFov = this.isMobile ? (camCfg.introStartFovMobile ?? 108) : (camCfg.introStartFov ?? 102);
    this.introHoldMs = camCfg.introHoldMs ?? 450;
    this.introDurationMs = camCfg.introDurationMs ?? 4000;

    this.scenicYaw = camCfg.targetYaw ?? -166;
    this.scenicPitch = camCfg.targetPitch ?? -36;
    this.scenicFov = this.isMobile ? (camCfg.targetFovMobile ?? 102) : (camCfg.targetFov ?? 95);

    this.diveYaw = camCfg.diveYaw ?? 12;
    this.divePitch = camCfg.divePitch ?? -88.8;
    this.diveFov = this.isMobile ? (camCfg.diveFovMobile ?? 66) : (camCfg.diveFov ?? 54);
    this.diveDurationMs = camCfg.diveDurationMs ?? 1750;

    // Estados internos
    this.isInitialized = false;
    this.isRunning = false;
    this.isTextureReady = false;
    this.warmupFramesRemaining = 2; // Aquece upload da textura 4K na GPU antes de iniciar o relógio da intro
    this.prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.isIntroPlaying = !this.prefersReducedMotion;
    this.introCompletedNotified = false;
    this.animFrameId = null;

    // Giro leve contínuo no mesmo sentido da subida
    this.autoRotate = !this.prefersReducedMotion;
    this.autoRotateSpeed = -0.032;

    // Three.js Core
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.sphereMesh = null;
    this.texture = null;

    // Coordenadas esféricas iniciais da câmera
    this.yaw = this.isIntroPlaying ? this.introStartYaw : this.scenicYaw;
    this.pitch = this.isIntroPlaying ? this.introStartPitch : this.scenicPitch;
    this.targetYaw = this.yaw;
    this.targetPitch = this.pitch;
    this.currentFov = this.isIntroPlaying ? this.introStartFov : this.scenicFov;

    // Variáveis de Interação (Arrasto/Touch)
    this.isPointerDown = false;
    this.lastPointerX = 0;
    this.lastPointerY = 0;

    // Timings & Animações
    this.introStartTime = null;
    this.diveAnim = null;

    // Binds
    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onWheel = this._onWheel.bind(this);
    this._onWindowResize = this._onWindowResize.bind(this);
    this._renderLoop = this._renderLoop.bind(this);
  }

  /**
   * Inicializa a cena Three.js e carrega a textura 360°
   * @param {string|HTMLCanvasElement} textureSource URL da imagem ou canvas procedural
   */
  init(textureSource) {
    if (this.isInitialized) return;

    this.scene = new THREE.Scene();

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const aspect = width / height;

    this.camera = new THREE.PerspectiveCamera(this.currentFov, aspect, 0.1, 1000);
    this.camera.position.set(0, 0, 0);
    this._applyCameraLookAt();

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.container.appendChild(this.renderer.domElement);

    // Esfera invertida 360°
    const geometry = new THREE.SphereGeometry(500, 64, 40);
    geometry.scale(-1, 1, 1);

    this._applyTexture(textureSource, geometry);
    this._bindEvents();

    this.isInitialized = true;
    this.isRunning = true;
    this.animFrameId = requestAnimationFrame(this._renderLoop);
  }

  _applyTexture(source, geometry) {
    const handleTextureReady = (tex) => {
      this.texture = tex;
      this.texture.colorSpace = THREE.SRGBColorSpace;
      this.texture.minFilter = THREE.LinearFilter;
      this.texture.magFilter = THREE.LinearFilter;
      this.texture.generateMipmaps = false;

      const material = new THREE.MeshBasicMaterial({ map: this.texture });
      this.sphereMesh = new THREE.Mesh(geometry, material);
      this.scene.add(this.sphereMesh);

      this.isTextureReady = true;
      this.warmupFramesRemaining = 2;
      this.introStartTime = null;
      this._hidePreloader();

      if (typeof this.onTextureReady === 'function') {
        this.onTextureReady();
      }

      if (!this.isIntroPlaying) {
        this._notifyIntroComplete();
      }
    };

    if (typeof source === 'string') {
      const loader = new THREE.TextureLoader();
      loader.load(
        source,
        (loadedTex) => {
          console.log('[Scene360] Textura 360° carregada com sucesso.');
          handleTextureReady(loadedTex);
        },
        undefined,
        (err) => {
          console.warn('[Scene360] Falha ao carregar textura externa. Utilizando fallback.', err);
          this._loadProceduralTexture(geometry);
        }
      );
    } else if (source instanceof HTMLCanvasElement) {
      handleTextureReady(new THREE.CanvasTexture(source));
    }
  }

  _loadProceduralTexture(geometry) {
    import('./media-fallback.js').then(({ generateSkyline360Canvas }) => {
      const canvas = generateSkyline360Canvas();
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;

      const material = new THREE.MeshBasicMaterial({ map: tex });
      this.sphereMesh = new THREE.Mesh(geometry, material);
      this.scene.add(this.sphereMesh);

      this.isTextureReady = true;
      this.warmupFramesRemaining = 2;
      this.introStartTime = null;
      this._hidePreloader();

      if (typeof this.onTextureReady === 'function') {
        this.onTextureReady();
      }

      if (!this.isIntroPlaying) {
        this._notifyIntroComplete();
      }
    });
  }

  _hidePreloader() {
    const preloader = document.getElementById('hero-preloader');
    if (preloader) {
      preloader.classList.add('is-hidden');
    }
  }

  _notifyIntroComplete() {
    if (this.introCompletedNotified) return;
    this.introCompletedNotified = true;
    if (typeof this.onIntroComplete === 'function') {
      this.onIntroComplete();
    }
  }

  _applyCameraLookAt() {
    if (!this.camera) return;
    const clampedPitch = Math.max(-89.2, Math.min(85, this.pitch));
    const phi = THREE.MathUtils.degToRad(90 - clampedPitch);
    const theta = THREE.MathUtils.degToRad(this.yaw);
    this.camera.lookAt(
      500 * Math.sin(phi) * Math.cos(theta),
      500 * Math.cos(phi),
      500 * Math.sin(phi) * Math.sin(theta)
    );
  }

  /**
   * Ciclo Principal de Renderização a 60fps
   */
  _renderLoop(timestamp) {
    if (!this.isRunning) return;

    if (this.diveAnim) {
      // --- FASE 3: Mergulho Cinematográfico sobre a Casa (5º print -> 6º print 3D) ---
      const d = this.diveAnim;
      const rawT = Math.min((timestamp - d.startTime) / d.duration, 1.0);
      const ease = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

      this.pitch = THREE.MathUtils.lerp(d.fromPitch, d.toPitch, ease);
      this.yaw = THREE.MathUtils.lerp(d.fromYaw, d.toYaw, ease);
      this.targetPitch = this.pitch;
      this.targetYaw = this.yaw;

      this.camera.fov = THREE.MathUtils.lerp(d.fromFov, d.toFov, ease);
      this.camera.updateProjectionMatrix();
      this._applyCameraLookAt();
      this.renderer.render(this.scene, this.camera);

      // Dispara o crossfade exatamente quando o enquadramento do 5º print já está encaixado
      if (!d.midpointFired && rawT >= 0.86) {
        d.midpointFired = true;
        if (typeof d.onMidpoint === 'function') d.onMidpoint();
      }
      if (rawT >= 1.0) {
        const doneCb = d.onComplete;
        this.diveAnim = null;
        if (typeof doneCb === 'function') doneCb();
      }
    } else if (this.isIntroPlaying && this.isTextureReady) {
      // --- FASE 1: Abertura Aérea (3º print) -> Giro + Elevação suave -> Panorâmica (4º print) ---
      // Renderiza 2 frames de aquecimento após o upload da textura 4K para evitar qualquer engasgo inicial!
      if (this.warmupFramesRemaining > 0) {
        this.warmupFramesRemaining -= 1;
        this.yaw = this.introStartYaw;
        this.pitch = this.introStartPitch;
        this.camera.fov = this.introStartFov;
        this.camera.updateProjectionMatrix();
        this._applyCameraLookAt();
        this.renderer.render(this.scene, this.camera);
        this.animFrameId = requestAnimationFrame(this._renderLoop);
        return;
      }
      if (this.introStartTime === null) {
        this.introStartTime = timestamp;
      }

      const elapsed = timestamp - this.introStartTime;
      if (elapsed < this.introHoldMs) {
        this.yaw = this.introStartYaw;
        this.pitch = this.introStartPitch;
        this.camera.fov = this.introStartFov;
      } else {
        const rawT = Math.min((elapsed - this.introHoldMs) / this.introDurationMs, 1.0);
        // Curva suave (aceleração e desaceleração ultra-cinematográfica)
        const ease = rawT < 0.5
          ? 4 * rawT * rawT * rawT
          : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

        this.yaw = THREE.MathUtils.lerp(this.introStartYaw, this.scenicYaw, ease);
        this.pitch = THREE.MathUtils.lerp(this.introStartPitch, this.scenicPitch, ease);
        this.camera.fov = THREE.MathUtils.lerp(this.introStartFov, this.scenicFov, ease);

        // Exibe o card "Começar Visita" suavemente ao concluir a chegada
        if (rawT >= 1.0) {
          this.isIntroPlaying = false;
          this.targetYaw = this.yaw;
          this.targetPitch = this.pitch;
          this._notifyIntroComplete();
        }
      }

      this.targetYaw = this.yaw;
      this.targetPitch = this.pitch;
      this.camera.updateProjectionMatrix();
      this._applyCameraLookAt();
      this.renderer.render(this.scene, this.camera);
    } else {
      // --- FASE 2: Modo Panorâmico Interativo (Giro leve contínuo + Arrasto/Zoom livres) ---
      if (this.autoRotate && !this.isPointerDown) {
        this.targetYaw += this.autoRotateSpeed;
      }
      this.pitch += (this.targetPitch - this.pitch) * 0.08;
      this.yaw += (this.targetYaw - this.yaw) * 0.08;
      this.pitch = Math.max(-89, Math.min(85, this.pitch));

      this._applyCameraLookAt();
      this.renderer.render(this.scene, this.camera);
    }

    this.animFrameId = requestAnimationFrame(this._renderLoop);
  }

  // ==========================================================================
  // CONTROLES DE INTERAÇÃO (MOUSE, TOUCH E ZOOM)
  // ==========================================================================
  _bindEvents() {
    this.container.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
    window.addEventListener('pointerup', this._onPointerUp, { passive: true });
    window.addEventListener('pointercancel', this._onPointerUp, { passive: true });
    window.addEventListener('resize', this._onWindowResize);
    window.addEventListener('wheel', this._onWheel, { passive: false });
  }

  _unbindEvents() {
    this.container.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    window.removeEventListener('resize', this._onWindowResize);
    window.removeEventListener('wheel', this._onWheel);
  }

  _onPointerDown(e) {
    if (this.diveAnim) return;
    if (e.target && e.target.closest && e.target.closest('button, a, .guided-hero-card, .guided-top-bar, .hero-cta-actions')) {
      return;
    }

    this.autoRotate = false;

    if (this.isIntroPlaying) {
      this.isIntroPlaying = false;
      this.targetYaw = this.yaw;
      this.targetPitch = this.pitch;
      this._notifyIntroComplete();
    }

    this.isPointerDown = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  }

  _onPointerMove(e) {
    if (!this.isPointerDown) return;

    const deltaX = e.clientX - this.lastPointerX;
    const deltaY = e.clientY - this.lastPointerY;

    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    const sensitivity = 0.22;
    this.targetYaw -= deltaX * sensitivity;
    this.targetPitch = Math.max(-89, Math.min(85, this.targetPitch + deltaY * sensitivity));
  }

  _onPointerUp() {
    this.isPointerDown = false;
  }

  _onWheel(e) {
    if (!this.isRunning || this.diveAnim) return;
    const heroEl = document.getElementById('state-hero');
    if (!heroEl || !heroEl.classList.contains('is-active')) return;

    e.preventDefault();
    if (this.isIntroPlaying) {
      this.isIntroPlaying = false;
      this.targetYaw = this.yaw;
      this.targetPitch = this.pitch;
      this._notifyIntroComplete();
    }

    const zoomDelta = e.deltaY * 0.05;
    this.camera.fov = Math.max(35, Math.min(112, this.camera.fov + zoomDelta));
    this.camera.updateProjectionMatrix();
  }

  _onWindowResize() {
    if (!this.renderer || !this.camera || !this.container) return;

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const camCfg = this.config.camera360 || {};

    this.isMobile = width <= 768;
    this.introStartFov = this.isMobile ? (camCfg.introStartFovMobile ?? 108) : (camCfg.introStartFov ?? 102);
    this.scenicFov = this.isMobile ? (camCfg.targetFovMobile ?? 102) : (camCfg.targetFov ?? 95);
    this.diveFov = this.isMobile ? (camCfg.diveFovMobile ?? 64) : (camCfg.diveFov ?? 54);

    this.camera.aspect = width / height;
    if (!this.isIntroPlaying && !this.diveAnim) {
      this.camera.fov = this.scenicFov;
    }
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  /**
   * Leva a câmera 360° suavemente para a posição do 5º print (enquadramento horizontal
   * perfeito sobre a casa, Edícula à esquerda, Rua/PARE à direita, Jardim acima)
   * para mesclar sem corte com o 6º print da Maquete 3D!
   */
  diveIntoHouse(onMidpoint, onComplete) {
    if (!this.isInitialized || !this.camera) {
      if (typeof onMidpoint === 'function') onMidpoint();
      if (typeof onComplete === 'function') onComplete();
      return;
    }

    this.isIntroPlaying = false;
    this.autoRotate = false;

    // Calcula o menor caminho angular até diveYaw (12°) para giro natural e limpo
    const curYaw = this.yaw;
    const deltaYaw = ((((this.diveYaw - curYaw) % 360) + 540) % 360) - 180;
    const targetYaw = curYaw + deltaYaw;

    this.diveAnim = {
      startTime: performance.now(),
      duration: this.diveDurationMs,
      fromPitch: this.pitch,
      toPitch: this.divePitch,
      fromYaw: curYaw,
      toYaw: targetYaw,
      fromFov: this.camera.fov,
      toFov: this.diveFov,
      midpointFired: false,
      onMidpoint,
      onComplete
    };
  }

  /**
   * Restaura a vista panorâmica (4º print) caso o usuário retorne à Etapa 1
   */
  resetAerialView() {
    this.diveAnim = null;
    this.isIntroPlaying = false;
    if (!this.camera) return;
    this.yaw = this.scenicYaw;
    this.targetYaw = this.scenicYaw;
    this.pitch = this.scenicPitch;
    this.targetPitch = this.scenicPitch;
    this.camera.fov = this.scenicFov;
    this.camera.updateProjectionMatrix();
    this._applyCameraLookAt();
    this.autoRotate = !this.prefersReducedMotion;
  }

  // ==========================================================================
  // GESTÃO DE CICLO DE VIDA (DESCARTE E PAUSA DE GPU/VRAM)
  // ==========================================================================
  pause() {
    if (!this.isRunning) return;
    this.isRunning = false;
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    console.log('[Scene360] Render Loop pausado (Economia de GPU).');
  }

  resume() {
    if (this.isRunning || !this.isInitialized) return;
    this.isRunning = true;
    this.animFrameId = requestAnimationFrame(this._renderLoop);
    console.log('[Scene360] Render Loop retomado.');
  }

  dispose() {
    this.pause();
    this._unbindEvents();

    if (this.sphereMesh) {
      if (this.sphereMesh.geometry) this.sphereMesh.geometry.dispose();
      if (this.sphereMesh.material) {
        if (this.sphereMesh.material.map) this.sphereMesh.material.dispose();
        this.sphereMesh.material.dispose();
      }
      this.scene.remove(this.sphereMesh);
      this.sphereMesh = null;
    }

    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement && this.renderer.domElement.parentNode) {
        this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
      }
      this.renderer = null;
    }

    this.scene = null;
    this.camera = null;
    this.isInitialized = false;
    console.log('[Scene360] Cena e texturas destruídas.');
  }
}
