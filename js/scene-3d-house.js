/**
 * ============================================================================
 * EXPLORADOR ARQUITETÔNICO 3D INTERATIVO (THREE.JS + BLENDER GLB) — v3.5
 * RESIDÊNCIA AURIFLAMA — DNA "THE WAVE" + "IOS GALLERY"
 *
 * Melhorias v3.5:
 *  - Rotação 360° em 1ª Pessoa dentro dos cômodos (pivô a 18 cm do olho:
 *    a câmera NUNCA atravessa as paredes ao arrastar para olhar ao redor!)
 *  - Lente arquitetônica ampla (FOV 74° desktop / 78° mobile + zoom por scroll
 *    na lente 52°–86°) transmitindo a amplitude real dos 301,45 m²
 *  - Iluminação real-time enriquecida (luz quente interna ativa já no modo Dia
 *    + transição dramática para Noite / Entardecer com LEDs e luminárias 2700K)
 * ============================================================================
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Sky } from 'three/addons/objects/Sky.js';

export class House3DExplorer {
  constructor(container, config, callbacks = {}) {
    this.container = container;
    this.config = config;
    this.rooms = config.rooms3D || [];
    this.onOpenRealVideo = callbacks.onOpenRealVideo || (() => {});
    this.onLoadProgress = callbacks.onLoadProgress || (() => {});
    this.tourAudio = callbacks.tourAudio || null;

    this.MODEL_FALLBACK_BYTES = 38145132; // ~36.38 MB (casa_auriflama.glb)
    this._modelBufferPromise = null;
    this._readyResolvers = [];
    this._deferHeavyWork = false;
    this._deferredQueue = [];
    this.loadProgress = {
      pct: 0,
      loadedMB: 0,
      totalMB: 36.4,
      stage: 'Preparando Maquete 3D...',
      isReady: false,
      error: null
    };

    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;
    this.pmremGenerator = null;
    this.envRT = null;

    this.houseModel = null;
    this.roofGroup = null;
    this.furnitureGroup = null;
    this.lightsGroup = null;

    this.sunLight = null;
    this.hemiLight = null;
    this.interiorPointLights = [];
    this.emissiveMeshes = [];

    this.isInitialized = false;
    this.isLoaded = false;
    this.isPaused = true;
    this.animFrameId = null;

    this.currentRoomId = 'dollhouse';
    this.isFurnished = true;
    this.isNightMode = false;

    this.flight = null;
    this.lightLerp = { current: 0, target: 0 };
    this._dollhouseRoofAutoShown = false;
    this.skyDome = null;

    // Apresentação Cinematográfica Automática (playing | paused | idle)
    this.autoTour = null;
    this.tourState = 'idle';
    this._pendingCinematicStart = false;

    // DOM HUD
    this.pinsLayer = document.getElementById('explorer-3d-pins');
    this.railContainer = document.getElementById('explorer-room-rail');
    this.loaderEl = document.getElementById('explorer-3d-loader');
    this.loaderBar = document.getElementById('loader-3d-progress');
    this.loaderPct = document.getElementById('loader-3d-percent');
    this.loaderStageEl = document.getElementById('loader-3d-stage');
    this.loaderMetaEl = document.getElementById('loader-3d-meta');
    this.titleEl = document.getElementById('explorer-room-title');
    this.dimsEl = document.getElementById('explorer-room-dims');
    this.subtitleEl = document.getElementById('explorer-room-subtitle');
    this.toastEl = document.getElementById('explorer-toast');
    this.autoTourPillEl = document.getElementById('explorer-autotour-pill');
    this.autoTourLabelEl = document.getElementById('explorer-autotour-label');
    this.btnToggleTourPlay = document.getElementById('btn-3d-tour-playpause');
    this.btnRestartTour = document.getElementById('btn-3d-tour-restart');
    this.btnToggleAudio = document.getElementById('btn-3d-toggle-audio');
    this.stateExplorerEl = document.getElementById('state-explorer-3d');

    this.btnToggleDollhouse = document.getElementById('btn-3d-dollhouse');
    this.btnToggleFurnished = document.getElementById('btn-3d-furnished');
    this.btnToggleLighting = document.getElementById('btn-3d-lighting');

    this.activePins = [];
    this._projVec = new THREE.Vector3();
    this._onResizeBound = this._onResize.bind(this);
    this._onKeyDownBound = this._onKeyDown.bind(this);
    this._onWheelBound = this._onWheel.bind(this);
  }

  /**
   * Pré-busca apenas os bytes do GLB via fetch/ReadableStream em segundo plano
   * (zero impacto na GPU/FPS da abertura 360° e progresso garantido mesmo sem Content-Length!)
   */
  prefetchModelBytes() {
    if (this._modelBufferPromise) return this._modelBufferPromise;

    const url = `${this.config.media.model3D}?v=7.3`;
    this._emitLoadProgress({
      pct: Math.max(this.loadProgress.pct, 2),
      loadedMB: 0,
      totalMB: +(this.MODEL_FALLBACK_BYTES / (1024 * 1024)).toFixed(1),
      stage: 'Baixando Maquete 3D...',
      isReady: false,
      error: null
    });

    this._modelBufferPromise = fetch(url)
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} ao baixar modelo 3D`);
        }

        const headerLen = Number(res.headers.get('content-length')) || 0;
        const expectedTotal = headerLen > 100000 ? headerLen : this.MODEL_FALLBACK_BYTES;

        if (!res.body || typeof res.body.getReader !== 'function') {
          const buf = await res.arrayBuffer();
          const mb = +(buf.byteLength / (1024 * 1024)).toFixed(1);
          this._emitLoadProgress({
            pct: 60,
            loadedMB: mb,
            totalMB: mb || 36.4,
            stage: 'Download concluído • Preparando 3D...',
            isReady: false,
            error: null
          });
          return buf;
        }

        const reader = res.body.getReader();
        const chunks = [];
        let bytesLoaded = 0;
        let lastEmitTs = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            bytesLoaded += value.byteLength;

            const now = performance.now();
            if (now - lastEmitTs >= 65) {
              lastEmitTs = now;
              const effectiveTotal = Math.max(expectedTotal, bytesLoaded);
              const pct = Math.min(60, Math.max(2, Math.round((bytesLoaded / effectiveTotal) * 60)));
              this._emitLoadProgress({
                pct,
                loadedMB: +(bytesLoaded / (1024 * 1024)).toFixed(1),
                totalMB: +(effectiveTotal / (1024 * 1024)).toFixed(1),
                stage: 'Baixando Maquete 3D...',
                isReady: false,
                error: null
              });
            }
          }
        }

        const merged = new Uint8Array(bytesLoaded);
        let offset = 0;
        for (const chunk of chunks) {
          merged.set(chunk, offset);
          offset += chunk.byteLength;
        }

        const finalMB = +(bytesLoaded / (1024 * 1024)).toFixed(1);
        this._emitLoadProgress({
          pct: 60,
          loadedMB: finalMB,
          totalMB: finalMB || 36.4,
          stage: 'Download concluído • Preparando 3D...',
          isReady: false,
          error: null
        });

        return merged.buffer;
      })
      .catch((err) => {
        this._modelBufferPromise = null;
        throw err;
      });

    return this._modelBufferPromise;
  }

  _emitLoadProgress(patch) {
    this.loadProgress = { ...this.loadProgress, ...patch };
    const { pct, loadedMB, totalMB, stage, isReady, error } = this.loadProgress;

    if (this.loaderBar) this.loaderBar.style.width = `${pct}%`;
    if (this.loaderPct) this.loaderPct.textContent = error ? 'Erro' : `${pct}%`;
    if (this.loaderStageEl) this.loaderStageEl.textContent = error || stage;
    if (this.loaderMetaEl) {
      if (error) {
        this.loaderMetaEl.textContent = 'Verifique sua conexão e recarregue a página';
      } else if (isReady) {
        this.loaderMetaEl.textContent = 'Maquete pronta para explorar';
      } else if (pct >= 94) {
        this.loaderMetaEl.textContent = 'Compilando luzes e reflexos na GPU...';
      } else if (pct >= 78) {
        this.loaderMetaEl.textContent = 'Enviando texturas em alta definição...';
      } else if (pct >= 62) {
        this.loaderMetaEl.textContent = 'Montando estrutura e móveis 3D...';
      } else if (loadedMB > 0) {
        this.loaderMetaEl.textContent = `${loadedMB.toFixed(1).replace('.', ',')} de ${totalMB.toFixed(1).replace('.', ',')} MB carregados`;
      } else {
        this.loaderMetaEl.textContent = 'Conectando ao servidor...';
      }
    }

    if (typeof this.onLoadProgress === 'function') {
      this.onLoadProgress(this.loadProgress);
    }
  }

  /**
   * Pausa temporariamente etapas pesadas de CPU/GPU (parse/compile) durante
   * o mergulho 360° para manter 60 FPS lisos, mantendo o download de rede ativo.
   */
  setDeferHeavyWork(defer) {
    this._deferHeavyWork = Boolean(defer);
    if (!this._deferHeavyWork && this._deferredQueue.length > 0) {
      const queue = this._deferredQueue.splice(0);
      queue.forEach((fn) => fn());
    }
  }

  _runWhenNotDeferred(fn) {
    if (this._deferHeavyWork) {
      this._deferredQueue.push(fn);
    } else {
      fn();
    }
  }

  whenReady() {
    if (this.isLoaded) return Promise.resolve();
    this.preload();
    return new Promise((resolve, reject) => {
      this._readyResolvers.push({ resolve, reject });
    });
  }

  preload() {
    if (!this.isInitialized) {
      this.init(false);
    }
  }

  init(autoResume = true) {
    if (this.isInitialized) return;
    this.isInitialized = true;

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcbdced);
    this.scene.fog = new THREE.FogExp2(0xd9e5f0, 0.0052);

    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.06, 220);
    const startRoom = this.rooms[0];
    this.camera.position.set(...startRoom.camPos);

    const isMobileGpu = window.innerWidth <= 768;
    this.renderer = new THREE.WebGLRenderer({
      antialias: !isMobileGpu,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobileGpu ? 1.5 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // Céu físico Preetham apenas como domo visual (evita estouro HDR nas paredes!)
    this.skyDome = new Sky();
    this.skyDome.scale.setScalar(260);
    const skyUniforms = this.skyDome.material.uniforms;
    skyUniforms['turbidity'].value = 4.6;
    skyUniforms['rayleigh'].value = 1.45;
    skyUniforms['mieCoefficient'].value = 0.004;
    skyUniforms['mieDirectionalG'].value = 0.80;
    const sunVec = new THREE.Vector3();
    sunVec.setFromSphericalCoords(1, THREE.MathUtils.degToRad(62), THREE.MathUtils.degToRad(56));
    skyUniforms['sunPosition'].value.copy(sunVec);
    this.scene.add(this.skyDome);

    // Environment normalizado (0..1) em RoomEnvironment: contraste rico e natural tanto de Dia quanto à Noite!
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.34;

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.target.set(...startRoom.camTarget);
    this._applyControlsLimits(true);

    this.controls.addEventListener('start', () => {
      if (this.tourState === 'playing') {
        this.pauseCinematicTour(true);
      }
      if (!this.flight) return;
      // Se o usuário arrastar durante o voo para um cômodo interno, finaliza o pouso dentro do cômodo
      // em vez de deixar a câmera presa fora do telhado!
      if (!this.flight.isDollhouseDest) {
        this.camera.position.copy(this.flight.toPos);
        this.controls.target.copy(this.flight.toTarget);
        this.camera.fov = this.flight.toFov;
        this.camera.updateProjectionMatrix();
        this._applyControlsLimits(false);
        this.flight = null;
      } else {
        this._applyControlsLimits(true);
        this.flight = null;
      }
    });

    this._setupLighting();
    this._renderRoomRail();
    this._bindControls();

    window.addEventListener('resize', this._onResizeBound);
    window.addEventListener('keydown', this._onKeyDownBound);
    this.container.addEventListener('wheel', this._onWheelBound, { passive: false });

    this._loadHouseGLB();
    if (autoResume) {
      this.resume();
    }
  }

  _setupLighting() {
    // Contraste quente/frio estilo Blender Cycles: céu azulado suave + sol dourado de fim de tarde!
    const isMobileGpu = window.innerWidth <= 768;
    this.hemiLight = new THREE.HemisphereLight(0xcfe2ff, 0x8f7e68, 0.44);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe9c8, 1.50);
    this.sunLight.position.set(28, 22, 18);
    this.sunLight.castShadow = true;
    const shadowSize = isMobileGpu ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 96;
    const d = 32;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.028;
    this.sunLight.shadow.radius = 2.6;
    this.sunLight.target.position.set(10, 0, -11);
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Iluminação quente 2700K em cada ambiente (suave de dia para não vazar pelas paredes; forte à noite!)
    const lightPositions = [
      [6.5, 2.65, -5.2],    // Estar 1
      [2.2, 2.65, -5.4],    // Estar 2
      [7.0, 2.65, -10.8],   // Copa
      [7.6, 2.65, -16.0],   // Cozinha
      [2.5, 2.65, -10.1],   // Dorm 1
      [2.2, 2.65, -13.2],   // Banh Social
      [2.0, 2.65, -16.1],   // Dorm 2
      [2.5, 2.65, -19.4],   // Suíte Master
      [6.08, 2.65, -19.45], // Closet
      [8.55, 2.65, -19.50], // Banh Suíte
      [6.50, 2.45, -24.45], // Despensa
      [9.70, 2.45, -25.30], // Banh Externo
      [11.6, 2.55, -11.05]  // Varanda
    ];

    lightPositions.forEach(([x, y, z]) => {
      const pt = new THREE.PointLight(0xffdfba, 0.42, 6.4, 2.0);
      pt.position.set(x, y, z);
      this.scene.add(pt);
      this.interiorPointLights.push(pt);
    });
  }

  /**
   * Utilitário: cede controle ao navegador para pintar a barra de progresso sem engasgar
   */
  _nextPaint(delayMs = 0) {
    return new Promise((resolve) => {
      requestAnimationFrame(() => {
        if (delayMs > 0) {
          setTimeout(resolve, delayMs);
        } else {
          requestAnimationFrame(resolve);
        }
      });
    });
  }

  /**
   * Envia todas as texturas únicas (198+) para a GPU em micro-lotes por frame,
   * evitando travamento da tela e movendo a barra de progresso suavemente (78% -> 94%).
   */
  async _uploadTexturesInBatches(rootObj) {
    const texSet = new Set();
    const texKeys = [
      'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap',
      'emissiveMap', 'bumpMap', 'alphaMap', 'clearcoatMap', 'clearcoatRoughnessMap',
      'specularColorMap', 'specularIntensityMap', 'transmissionMap'
    ];
    rootObj.traverse((child) => {
      if (!child.isMesh || !child.material) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const mat of mats) {
        for (const key of texKeys) {
          if (mat[key] && mat[key].isTexture) {
            texSet.add(mat[key]);
          }
        }
      }
    });

    const textures = Array.from(texSet);
    const total = textures.length;
    if (total === 0 || typeof this.renderer.initTexture !== 'function') return;

    const batchSize = window.innerWidth <= 768 ? 4 : 8;
    for (let i = 0; i < total; i += batchSize) {
      const end = Math.min(i + batchSize, total);
      for (let j = i; j < end; j++) {
        try {
          this.renderer.initTexture(textures[j]);
        } catch { /* ignora textura já vinculada */ }
      }
      const pct = 78 + Math.round((end / total) * 16); // 78% -> 94%
      this._emitLoadProgress({
        pct: Math.min(94, pct),
        stage: 'Carregando texturas e materiais...',
        isReady: false,
        error: null
      });
      await new Promise((r) => requestAnimationFrame(r));
    }
  }

  _loadHouseGLB() {
    if (this.loaderEl) this.loaderEl.classList.add('is-active');

    const loader = new GLTFLoader();
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    loader.setDRACOLoader(dracoLoader);

    const onModelParsed = async (gltf) => {
      try {
        this.houseModel = gltf.scene;
        this.houseModel.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
            if (child.material) {
              if (child.material.name && child.material.name.includes('Glass')) {
                child.material.transparent = true;
                child.material.depthWrite = false;
                child.castShadow = false;
              }
              if (child.material.emissiveIntensity > 0 || (child.material.name && (child.material.name.includes('Lamp') || child.material.name.includes('LED')))) {
                this.emissiveMeshes.push(child);
              }
            }
          }
        });

        this.roofGroup = this.houseModel.getObjectByName('Roof_Group');
        this.furnitureGroup = this.houseModel.getObjectByName('Furniture_Group');
        this.lightsGroup = this.houseModel.getObjectByName('Lights_Group');

        this.scene.add(this.houseModel);
        this.setFurnished(this.isFurnished, true);

        // Fase 4 (78% -> 94%): Upload progressivo de texturas em lotes por frame (zero travamento!)
        this._emitLoadProgress({
          pct: 78,
          stage: 'Carregando texturas e materiais...',
          isReady: false,
          error: null
        });
        await this._nextPaint();
        await this._uploadTexturesInBatches(this.houseModel);

        // Fase 5 (95% -> 99%): Compilação assíncrona de shaders + 1 frame de aquecimento
        this._emitLoadProgress({
          pct: 95,
          stage: 'Preparando luzes e gráficos 3D...',
          isReady: false,
          error: null
        });
        await this._nextPaint(35);

        try {
          if (this.roofGroup) this.roofGroup.visible = true;
          if (this.furnitureGroup) this.furnitureGroup.visible = true;
          if (typeof this.renderer.compileAsync === 'function') {
            await this.renderer.compileAsync(this.scene, this.camera);
          } else {
            this.renderer.compile(this.scene, this.camera);
          }
          this._emitLoadProgress({
            pct: 98,
            stage: 'Finalizando Maquete 3D...',
            isReady: false,
            error: null
          });
          await this._nextPaint();

          // Posiciona na planta aberta inicial e renderiza 1 frame de aquecimento fora da tela
          this.goToRoom('dollhouse', true);
          this.renderer.render(this.scene, this.camera);
        } catch (compileErr) {
          console.warn('[3D Explorer] Aviso no aquecimento GPU:', compileErr);
        }

        this.isLoaded = true;
        if (this._pendingCinematicStart) {
          this._pendingCinematicStart = false;
          this.startCinematicTour();
        } else {
          this._syncTourPillUI();
        }

        this._emitLoadProgress({
          pct: 100,
          stage: 'Maquete 3D pronta!',
          isReady: true,
          error: null
        });

        if (this.loaderEl) {
          setTimeout(() => this.loaderEl.classList.remove('is-active'), 260);
        }

        const pending = this._readyResolvers.splice(0);
        pending.forEach((p) => p.resolve());

        dracoLoader.dispose();
        console.log('%c[3D Explorer v3.8] Casa Auriflama carregada com texturas em lotes + shaders compilados!', 'color: #10b981; font-weight: bold;');
      } catch (err) {
        onModelError(err);
      }
    };

    const onModelError = (err) => {
      console.error('[3D Explorer] Falha ao carregar casa_auriflama.glb:', err);
      this._emitLoadProgress({
        stage: 'Erro ao carregar modelo 3D',
        isReady: false,
        error: 'Erro ao carregar modelo 3D'
      });
      const pending = this._readyResolvers.splice(0);
      pending.forEach((p) => p.reject(err));
      dracoLoader.dispose();
    };

    this.prefetchModelBytes()
      .then(async (arrayBuffer) => {
        this._emitLoadProgress({
          pct: Math.max(this.loadProgress.pct, 66),
          stage: 'Montando estrutura e móveis 3D...',
          isReady: false,
          error: null
        });
        await this._nextPaint(30);
        loader.parse(arrayBuffer, '', onModelParsed, onModelError);
      })
      .catch(() => {
        // Fallback direto via GLTFLoader.load caso fetch/stream não esteja disponível
        loader.load(
          `${this.config.media.model3D}?v=7.3`,
          onModelParsed,
          (xhr) => {
            const total = xhr.total > 100000 ? xhr.total : this.MODEL_FALLBACK_BYTES;
            const effectiveTotal = Math.max(total, xhr.loaded || 0);
            const pct = Math.min(60, Math.max(2, Math.round(((xhr.loaded || 0) / effectiveTotal) * 60)));
            this._emitLoadProgress({
              pct,
              loadedMB: +((xhr.loaded || 0) / (1024 * 1024)).toFixed(1),
              totalMB: +(effectiveTotal / (1024 * 1024)).toFixed(1),
              stage: 'Baixando Maquete 3D...',
              isReady: false,
              error: null
            });
          },
          onModelError
        );
      });
  }

  _renderRoomRail() {
    if (!this.railContainer) return;
    this.railContainer.innerHTML = '';

    this.rooms.forEach((room) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rail-room-card';
      btn.dataset.roomId = room.id;
      btn.innerHTML = `
        <div class="rail-thumb-wrap">
          <img src="${room.thumb}?v=7.3" alt="${room.shortName}" loading="lazy" />
          ${room.isDollhouse ? '<span class="rail-badge">3D</span>' : ''}
        </div>
        <span class="rail-room-label">${room.shortName}</span>
      `;
      btn.addEventListener('click', () => {
        if (this.tourState === 'playing') this.pauseCinematicTour(false);
        this.goToRoom(room.id);
      });
      this.railContainer.appendChild(btn);
    });
  }

  _bindControls() {
    if (this.btnToggleDollhouse) {
      this.btnToggleDollhouse.addEventListener('click', () => {
        if (this.tourState === 'playing') this.pauseCinematicTour(false);
        if (this.currentRoomId === 'dollhouse') {
          this.goToRoom('salas');
        } else {
          this.goToRoom('dollhouse');
        }
      });
    }

    if (this.btnToggleFurnished) {
      this.btnToggleFurnished.addEventListener('click', () => {
        this.setFurnished(!this.isFurnished);
      });
    }

    if (this.btnToggleLighting) {
      this.btnToggleLighting.addEventListener('click', () => {
        this.setNightMode(!this.isNightMode);
      });
    }

    if (this.btnToggleTourPlay) {
      this.btnToggleTourPlay.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.tourState === 'playing') {
          this.pauseCinematicTour(true);
        } else if (this.tourState === 'paused' && this.autoTour) {
          this.resumeCinematicTour();
        } else {
          if (this.tourAudio) this.tourAudio.unlock();
          this.startCinematicTour();
        }
      });
    }

    if (this.btnRestartTour) {
      this.btnRestartTour.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.tourAudio) this.tourAudio.unlock();
        this.startCinematicTour();
        this._showToast('Apresentação reiniciada');
      });
    }

    if (this.btnToggleAudio && this.tourAudio) {
      const syncAudioBtn = (muted) => {
        this.btnToggleAudio.classList.toggle('is-muted', muted);
        this.btnToggleAudio.setAttribute('aria-pressed', String(!muted));
        this.btnToggleAudio.setAttribute('aria-label', muted ? 'Ativar narração e sons' : 'Silenciar narração e sons');
        this.btnToggleAudio.title = muted ? 'Ativar áudio' : 'Silenciar áudio';
      };
      this.tourAudio.onMuteChange(syncAudioBtn);
      syncAudioBtn(this.tourAudio.isMuted);

      this.btnToggleAudio.addEventListener('click', (e) => {
        e.stopPropagation();
        this.tourAudio.toggleMute();
      });
    }
  }

  stepRoom(delta) {
    if (!this.rooms.length) return;
    const idx = this.rooms.findIndex(r => r.id === this.currentRoomId);
    const nextIdx = (idx + delta + this.rooms.length) % this.rooms.length;
    this.goToRoom(this.rooms[nextIdx].id);
  }

  setFurnished(furnished, silent = false) {
    this.isFurnished = furnished;
    if (this.furnitureGroup) {
      this.furnitureGroup.visible = furnished;
    }
    if (this.btnToggleFurnished) {
      this.btnToggleFurnished.classList.toggle('is-active', furnished);
      this.btnToggleFurnished.setAttribute('aria-pressed', String(furnished));
      const lbl = this.btnToggleFurnished.querySelector('.dock-label');
      if (lbl) lbl.textContent = furnished ? 'Com Móveis' : 'Casa Vazia';
    }
    if (!silent) {
      this._showToast(furnished ? 'Exibindo sugestão mobiliada' : 'Exibindo a casa vazia (como ela está hoje)');
    }
  }

  setNightMode(night, silent = false) {
    this.isNightMode = night;
    this.lightLerp.target = night ? 1 : 0;
    if (this.btnToggleLighting) {
      this.btnToggleLighting.classList.toggle('is-active', night);
      this.btnToggleLighting.setAttribute('aria-pressed', String(night));
      const lbl = this.btnToggleLighting.querySelector('.dock-label');
      if (lbl) lbl.textContent = night ? 'Noite' : 'Dia';
    }
    if (!silent) {
      this._showToast(night ? 'Iluminação noturna acesa' : 'Luz natural do dia');
    }
  }

  /**
   * Voo suave de câmera até o cômodo:
   *  - Em Dollhouse: órbita ampla ao redor da maquete (teto oculto)
   *  - Em Cômodo Interno: câmera fixa no ponto de observação com pivô a 0.18m à frente,
   *    garantindo rotação 360° perfeita sem JAMAIS sair pelas paredes!
   */
  goToRoom(roomId, instant = false) {
    const room = this.rooms.find(r => r.id === roomId);
    if (!room) return;

    const prevRoom = this.rooms.find(r => r.id === this.currentRoomId);
    this.currentRoomId = room.id;
    this._dollhouseRoofAutoShown = false;

    if (this.roofGroup) {
      this.roofGroup.visible = room.roofVisible;
    }
    if (this.pinsLayer) {
      this.pinsLayer.style.opacity = '1';
      this.pinsLayer.style.transition = 'opacity 0.28s ease';
    }

    const isOrbit = Boolean(room.isDollhouse || room.orbitMode);
    const { pos: destPos, target: destTarget, fov: destFov } = this._computeResponsiveRoomCamera(room, isOrbit);

    // Libera limites temporariamente durante o voo de transição (ex: Dollhouse -> Interior)
    this.controls.minDistance = 0.05;
    this.controls.maxDistance = 80.0;

    if (instant) {
      this.camera.position.copy(destPos);
      this.controls.target.copy(destTarget);
      this.camera.fov = destFov;
      this.camera.updateProjectionMatrix();
      this._applyControlsLimits(isOrbit);
      this.controls.update();
    } else {
      const prevIsOrbit = Boolean(prevRoom && (prevRoom.isDollhouse || prevRoom.orbitMode));
      this.flight = {
        startTime: performance.now(),
        duration: !prevIsOrbit && !isOrbit ? 1050 : 1250,
        fromPos: this.camera.position.clone(),
        toPos: destPos,
        fromTarget: this.controls.target.clone(),
        toTarget: destTarget,
        fromFov: this.camera.fov,
        toFov: destFov,
        isDollhouseDest: isOrbit
      };
    }

    this._updateRoomHUD(room);
    this._rebuildScenePins(room);
  }

  _applyControlsLimits(isDollhouse) {
    if (!this.controls) return;
    if (isDollhouse) {
      this.controls.enablePan = true;
      this.controls.enableZoom = true;
      this.controls.rotateSpeed = 0.65;
      this.controls.zoomSpeed = 0.85;
      this.controls.minDistance = 8.5;
      this.controls.maxDistance = 52.0;
      this.controls.minPolarAngle = 0.14;
      this.controls.maxPolarAngle = Math.PI / 2.04;
    } else {
      // MODO 1ª PESSOA INTERNO (Estilo Matterport / IOS Gallery):
      // Pivô travado a ~18cm do olho -> girar 360° olha ao redor sem nunca sair da sala!
      this.controls.enablePan = false;
      this.controls.enableZoom = false; // Scroll ajusta o FOV da lente sem mover a câmera!
      this.controls.rotateSpeed = -0.46; // Arrasto natural estilo foto 360°
      this.controls.minDistance = 0.14;
      this.controls.maxDistance = 0.22;
      this.controls.minPolarAngle = Math.PI * 0.24;
      this.controls.maxPolarAngle = Math.PI * 0.76;
    }
  }

  /**
   * Dentro dos cômodos, o scroll faz zoom óptico suave (FOV 52° a 86°) mantendo a câmera dentro do ambiente!
   */
  _onWheel(e) {
    const room = this.rooms.find(r => r.id === this.currentRoomId);
    if (!room || room.isDollhouse || room.orbitMode || this.isPaused) return;

    e.preventDefault();
    const nextFov = THREE.MathUtils.clamp(this.camera.fov + e.deltaY * 0.035, 52, 86);
    this.camera.fov = nextFov;
    this.camera.updateProjectionMatrix();
  }

  _updateRoomHUD(room) {
    if (this.titleEl) this.titleEl.textContent = room.title;
    if (this.dimsEl) this.dimsEl.textContent = room.dimensions;
    if (this.subtitleEl) this.subtitleEl.textContent = room.subtitle;

    if (this.btnToggleDollhouse) {
      this.btnToggleDollhouse.classList.toggle('is-active', room.isDollhouse);
      const lbl = this.btnToggleDollhouse.querySelector('.dock-label');
      if (lbl) lbl.textContent = room.isDollhouse ? 'Ver por Dentro' : 'Planta de Cima';
    }

    if (this.railContainer) {
      this.railContainer.querySelectorAll('.rail-room-card').forEach((card) => {
        const active = card.dataset.roomId === room.id;
        card.classList.toggle('is-active', active);
        if (active) {
          card.setAttribute('aria-current', 'true');
          card.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        } else {
          card.removeAttribute('aria-current');
        }
      });
    }
  }

  _rebuildScenePins(activeRoom) {
    if (!this.pinsLayer) return;
    this.pinsLayer.innerHTML = '';
    this.activePins = [];

    if (activeRoom.isDollhouse) {
      this.rooms.filter(r => !r.isDollhouse && r.pinPos).forEach((room) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'scene-3d-pin is-dollhouse-pin';
        el.innerHTML = `<span class="pin-dot"></span><span class="pin-text">${room.shortName}</span>`;
        el.addEventListener('pointerdown', (e) => e.stopPropagation());
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this.tourState === 'playing') this.pauseCinematicTour(false);
          this.goToRoom(room.id);
        });
        this.pinsLayer.appendChild(el);
        this.activePins.push({ el, pos: new THREE.Vector3(...room.pinPos) });
      });
    } else if (activeRoom.portals && activeRoom.portals.length > 0) {
      activeRoom.portals.forEach((portal) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'scene-3d-pin is-portal-pin';
        el.innerHTML = `
          <span class="portal-ring">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <polyline points="9 18 15 12 9 6"></polyline>
            </svg>
          </span>
          <span class="pin-text">${portal.label}</span>
        `;
        el.addEventListener('pointerdown', (e) => e.stopPropagation());
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this.tourState === 'playing') this.pauseCinematicTour(false);
          this.goToRoom(portal.targetRoom);
        });
        this.pinsLayer.appendChild(el);
        this.activePins.push({ el, pos: new THREE.Vector3(...portal.pos) });
      });
    }
  }

  _updateProjectedPins() {
    if (!this.activePins.length || !this.camera) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;

    for (const item of this.activePins) {
      this._projVec.copy(item.pos).project(this.camera);
      if (this._projVec.z > 1.0) {
        item.el.style.opacity = '0';
        item.el.style.pointerEvents = 'none';
        continue;
      }
      const sx = (this._projVec.x * 0.5 + 0.5) * w;
      const sy = (-this._projVec.y * 0.5 + 0.5) * h;

      if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) {
        item.el.style.opacity = '0';
        item.el.style.pointerEvents = 'none';
      } else {
        item.el.style.opacity = '1';
        item.el.style.pointerEvents = 'auto';
        item.el.style.left = `${sx}px`;
        item.el.style.top = `${sy}px`;
      }
    }
  }

  // ==========================================================================
  // ENQUADRAMENTO RESPONSIVO MOBILE-FIRST (GARANTE CAMPO VISUAL COMPLETO EM 9:16)
  // ==========================================================================
  _getViewportMetrics() {
    const w = (this.container && this.container.clientWidth) || window.innerWidth;
    const h = (this.container && this.container.clientHeight) || window.innerHeight;
    const aspect = w / Math.max(1, h);
    const isPortrait = aspect < 0.92;
    const isMobile = w <= 768 || isPortrait;
    return { w, h, aspect, isPortrait, isMobile };
  }

  _computeResponsiveRoomCamera(room, isOrbit) {
    const { aspect, isPortrait, isMobile } = this._getViewportMetrics();
    const basePos = new THREE.Vector3(...room.camPos);
    const baseTarget = new THREE.Vector3(...room.camTarget);

    if (isOrbit) {
      let pos = basePos.clone();
      let target = baseTarget.clone();
      let fov = 42;
      if (isPortrait) {
        // Em telas verticais (smartphones), recua proporcionalmente e amplia o FOV
        // para que toda a casa / edícula / jardim caiba sem cortes laterais!
        const pullback = THREE.MathUtils.clamp(1.06 / Math.max(0.46, aspect), 1.25, 1.72);
        const offset = pos.clone().sub(target).multiplyScalar(pullback);
        if (room.isDollhouse) {
          offset.y *= 1.06;
        }
        pos = target.clone().add(offset);
        fov = 56;
      } else if (isMobile) {
        fov = 48;
      }
      return { pos, target, fov };
    }

    // Modo 1ª pessoa interno: pivô a 18 cm do olho + lente mais ampla em banheiros/closet e smartphones
    const lookDir = baseTarget.clone().sub(basePos).normalize();
    const target = basePos.clone().addScaledVector(lookDir, 0.18);
    const isTightRoom = room.id === 'banh_social' || room.id === 'banh_suite' || room.id === 'closet';
    let fov = isTightRoom ? 85 : 74;
    if (isPortrait) {
      if (isTightRoom) {
        fov = aspect < 0.55 ? 98 : 94;
      } else {
        fov = aspect < 0.55 ? 88 : 84;
      }
    } else if (isMobile) {
      fov = isTightRoom ? 90 : 80;
    }
    return { pos: basePos, target, fov };
  }

  _syncTourPillUI() {
    if (!this.autoTourPillEl) return;
    const isPlaying = this.tourState === 'playing';
    const isPaused = this.tourState === 'paused' && Boolean(this.autoTour);

    // Mantém o pill sempre acessível na Maquete 3D:
    // - Playing: expandido com rótulo + áudio + pausar + reiniciar
    // - Paused/Idle: reduzido a um ícone compacto de Play (+ Reiniciar quando pausado)
    this.autoTourPillEl.classList.add('is-visible');
    this.autoTourPillEl.classList.toggle('is-collapsed', !isPlaying);
    this.autoTourPillEl.classList.toggle('is-paused-mid', isPaused);

    if (this.btnToggleTourPlay) {
      this.btnToggleTourPlay.classList.toggle('is-playing', isPlaying);
      const label = isPlaying
        ? 'Pausar apresentação'
        : (isPaused ? 'Retomar apresentação de onde parou' : 'Iniciar apresentação guiada');
      this.btnToggleTourPlay.setAttribute('aria-label', label);
      this.btnToggleTourPlay.title = label;
    }
    if (this.btnRestartTour) {
      this.btnRestartTour.style.display = (isPlaying || isPaused) ? 'inline-flex' : 'none';
    }
  }

  _adaptExteriorShot(desktopPos, desktopTarget, desktopFov, mobileOverride = null) {
    const { aspect, isPortrait, isMobile } = this._getViewportMetrics();
    if (!isPortrait && !isMobile) {
      return {
        pos: desktopPos.clone(),
        target: desktopTarget.clone(),
        fov: desktopFov
      };
    }

    if (mobileOverride && isPortrait) {
      return {
        pos: mobileOverride.pos.clone(),
        target: mobileOverride.target.clone(),
        fov: mobileOverride.fov
      };
    }

    const pullback = isPortrait
      ? THREE.MathUtils.clamp(1.08 / Math.max(0.46, aspect), 1.28, 1.70)
      : 1.12;
    const target = desktopTarget.clone();
    const offset = desktopPos.clone().sub(target).multiplyScalar(pullback);
    const pos = target.clone().add(offset);
    const fov = isPortrait ? Math.min(60, desktopFov + 12) : Math.min(52, desktopFov + 5);
    return { pos, target, fov };
  }

  // ==========================================================================
  // APRESENTAÇÃO CINEMATOGRÁFICA AUTOMÁTICA COM NARRAÇÃO GEMINI TTS + SFX
  // (6º print -> Jardim/Varanda -> Fachada Noite -> Planta -> Cômodos Vazio/Mobiliado -> CTA)
  // ==========================================================================
  startCinematicTour() {
    if (!this.isLoaded) {
      this._pendingCinematicStart = true;
      return;
    }

    const { isPortrait } = this._getViewportMetrics();
    const getClipMs = (clipId, fallbackMs) => (
      this.tourAudio ? this.tourAudio.getClipDurationMs(clipId, fallbackMs) : fallbackMs
    );

    // Inicia sempre de Dia e com a vista de abertura idêntica ao 6º print
    this.flight = null;
    this.setNightMode(false, true);
    this.setFurnished(true, true);

    const dh = this.rooms[0];
    this.currentRoomId = 'dollhouse';
    this._dollhouseRoofAutoShown = false;
    if (this.roofGroup) this.roofGroup.visible = false;
    this._rebuildScenePins(dh);
    this._updateRoomHUD(dh);
    if (this.pinsLayer) this.pinsLayer.style.opacity = '1';

    if (this.stateExplorerEl) {
      this.stateExplorerEl.classList.add('is-autotour-active');
    }

    // Enquadramento inicial do 6º print (calibrado tanto para desktop 16:9 quanto smartphone 9:19)
    const startShot = this._adaptExteriorShot(
      new THREE.Vector3(3.6, 36.8, -10.5),
      new THREE.Vector3(7.0, 0.5, -10.5),
      44,
      {
        pos: new THREE.Vector3(2.2, 46.5, -10.5),
        target: new THREE.Vector3(6.2, 0.5, -10.5),
        fov: 58
      }
    );
    const startEndShot = this._adaptExteriorShot(
      new THREE.Vector3(3.6, 34.0, -10.5),
      new THREE.Vector3(7.0, 0.5, -10.5),
      44,
      {
        pos: new THREE.Vector3(2.2, 43.0, -10.5),
        target: new THREE.Vector3(6.2, 0.5, -10.5),
        fov: 57
      }
    );

    // Posição da Varanda & Jardim Privativo à FRENTE da árvore de sombra (X=27.5),
    // garantindo visão 100% livre dos arcos da varanda com folhagens apenas na moldura lateral!
    const gardenShot = this._adaptExteriorShot(
      new THREE.Vector3(24.0, 4.6, -11.2),
      new THREE.Vector3(9.8, 1.8, -11.0),
      48,
      {
        pos: new THREE.Vector3(24.8, 6.8, -11.2),
        target: new THREE.Vector3(10.0, 1.7, -11.0),
        fov: 66
      }
    );

    const facadeShot = this._adaptExteriorShot(
      new THREE.Vector3(4.2, 3.6, 13.8),
      new THREE.Vector3(6.2, 1.6, -1.8),
      44,
      {
        pos: new THREE.Vector3(3.2, 5.4, 20.8),
        target: new THREE.Vector3(5.8, 1.5, -2.2),
        fov: 56
      }
    );

    const overviewShot = this._adaptExteriorShot(
      new THREE.Vector3(25.0, 21.0, 5.2),
      new THREE.Vector3(6.0, 0.5, -12.2),
      42,
      {
        pos: new THREE.Vector3(32.5, 31.0, 9.8),
        target: new THREE.Vector3(5.8, 0.5, -11.8),
        fov: 56
      }
    );

    this.camera.position.copy(startShot.pos);
    this.controls.target.copy(startShot.target);
    this.camera.fov = startShot.fov;
    this.camera.updateProjectionMatrix();
    this.controls.minDistance = 0.05;
    this.controls.maxDistance = 95.0;
    this.controls.minPolarAngle = 0.04;
    this.controls.update();
    this._updateProjectedPins();
    this.renderer.render(this.scene, this.camera);

    const d0 = getClipMs('01_abertura_planta', 10500);
    const d1 = getClipMs('02_varanda_jardim', 9400);
    const d2 = getClipMs('03_fachada_noite', 9800);
    const d3 = getClipMs('04_planta_geral', 10400);
    const dEnd = getClipMs('16_encerramento', 15100);

    const steps = [
      // 0. Mescla no 6º print (Planta Baixa 3D aberta + boas-vindas do narrador)
      {
        type: 'move',
        label: 'Apresentação • Planta Baixa 3D',
        title: 'Planta Baixa 3D',
        dims: '301,45 m² Construídos • 1.201 m² Terreno',
        subtitle: 'Terreno de esquina amplo com jardim arborizado e planta inteligente',
        roofVisible: false,
        hidePins: false,
        roomId: 'dollhouse',
        narrationId: '01_abertura_planta',
        toPos: startEndShot.pos,
        toTarget: startEndShot.target,
        toFov: startEndShot.fov,
        duration: Math.max(4500, Math.round(d0 * 0.78)),
        holdMs: Math.max(1200, Math.round(d0 * 0.22) + 600)
      },
      // 1. Descida suave até a Varanda & Jardim Privativo (Dia, fechando o telhado na inclinação)
      {
        type: 'move',
        label: 'Apresentação • Jardim & Varanda',
        title: 'Varanda & Jardim Privativo',
        dims: '1.201 m² Terreno • 913,90 m² Área Verde',
        subtitle: 'Varanda principal em arcos integrada ao pomar arborizado',
        roofVisible: false,
        roofShowAt: 0.56,
        hidePins: false,
        narrationId: '02_varanda_jardim',
        toPos: gardenShot.pos,
        toTarget: gardenShot.target,
        toFov: gardenShot.fov,
        duration: 3400,
        holdMs: Math.max(2500, d1 - 3400 + 650),
        exteriorPanRad: isPortrait ? 0.28 : 0.14
      },
      // 2. Giro orbital até a Fachada Principal -> ativa MODO NOITE com brilho sonoro!
      {
        type: 'orbitArc',
        label: 'Apresentação • Fachada Noturna',
        title: 'Fachada Principal em Arcos',
        dims: 'Esquina • R. Vitório Federice, 4290 • Modo Noite',
        subtitle: 'Iluminação arquitetônica acolhedora destacando os arcos clássicos',
        roofVisible: true,
        hidePins: true,
        nightAt: 0.48,
        narrationId: '03_fachada_noite',
        pivot: new THREE.Vector3(8.0, 1.6, -5.0),
        toPos: facadeShot.pos,
        toTarget: facadeShot.target,
        toFov: facadeShot.fov,
        duration: 4000,
        holdMs: Math.max(3000, d2 - 4000 + 750),
        exteriorPanRad: isPortrait ? 0.24 : 0.12
      },
      // 3. Subida abrindo o telhado (em Modo Noite iluminado!) e preparando modo Casa Vazia
      {
        type: 'move',
        label: 'Apresentação • Tour pelos Cômodos',
        title: 'Planta Baixa Interativa 3D',
        dims: '301,45 m² Construídos • 3 Dormitórios (1 Suíte)',
        subtitle: 'Cada ambiente mostrado primeiro vazio (como entregue) e depois mobiliado',
        roofVisible: false,
        hidePins: false,
        emptyAt: 0.60,
        roomId: 'dollhouse',
        narrationId: '04_planta_geral',
        toPos: overviewShot.pos,
        toTarget: overviewShot.target,
        toFov: overviewShot.fov,
        duration: 2800,
        holdMs: Math.max(3200, d3 - 2800 + 650)
      }
    ];

    // 4. Sequência dos 11 cômodos sincronizados com as narrações Gemini TTS:
    //    - Salas & Arco: câmera posicionada p/ varrer 148° mostrando Estar 2 (Arco), Sofás E Smart TV 65" na parede Leste!
    //    - Banheiros & Closet: lente grande-angular (FOV até 98°) + giro amplo (148°-166°) cobrindo box, vaso e pia/espelho!
    //    - Cômodos mobiliáveis: varredura completa VAZIO (ida) -> revela móveis -> varredura completa MOBILIADO (volta)!
    const roomSpecs = [
      {
        id: 'varanda', clip: '05_varanda', emptyFirst: true,
        panDesktop: 0.92, panPortrait: 1.28
      },
      {
        id: 'salas', clip: '06_salas', emptyFirst: true,
        tourCamPos: [5.15, 1.56, -3.55],
        tourCamTarget: [5.20, 1.24, -7.80],
        fovDesktop: 80, fovPortrait: 92,
        panDesktop: 2.38, panPortrait: 2.58
      },
      {
        id: 'copa', clip: '07_copa', emptyFirst: true,
        panDesktop: 1.05, panPortrait: 1.48
      },
      {
        id: 'cozinha', clip: '08_cozinha', emptyFirst: true,
        panDesktop: 1.12, panPortrait: 1.54
      },
      {
        id: 'dorm1', clip: '09_dorm1', emptyFirst: true,
        panDesktop: 0.98, panPortrait: 1.42
      },
      {
        id: 'banh_social', clip: '10_banh_social', emptyFirst: false,
        tourCamPos: [2.32, 1.50, -12.22],
        tourCamTarget: [2.15, 1.12, -14.25],
        fovDesktop: 86, fovPortrait: 98,
        panDesktop: 2.48, panPortrait: 2.66
      },
      {
        id: 'dorm2', clip: '11_dorm2', emptyFirst: true,
        panDesktop: 0.98, panPortrait: 1.42
      },
      {
        id: 'suite', clip: '12_suite', emptyFirst: true,
        panDesktop: 1.04, panPortrait: 1.48
      },
      {
        id: 'closet', clip: '13_closet', emptyFirst: true,
        fovDesktop: 86, fovPortrait: 96,
        panDesktop: 2.05, panPortrait: 2.32
      },
      {
        id: 'banh_suite', clip: '14_banh_suite', emptyFirst: false,
        tourCamPos: [7.48, 1.48, -19.55],
        tourCamTarget: [9.65, 1.18, -19.55],
        fovDesktop: 88, fovPortrait: 98,
        panDesktop: 2.72, panPortrait: 2.92
      },
      {
        id: 'edicula_horta', clip: '15_edicula_horta', emptyFirst: true,
        panDesktop: 0.56, panPortrait: 0.72
      }
    ];

    roomSpecs.forEach((spec) => {
      const r = this.rooms.find(item => item.id === spec.id);
      if (!r) return;
      const clipMs = getClipMs(spec.clip, 11000);
      const flightMs = 1400;
      const panMs = Math.max(5400, clipMs - 950 + 850);
      steps.push({
        type: 'room',
        room: r,
        label: `Apresentação • ${r.shortName}`,
        narrationId: spec.clip,
        showEmptyFirst: spec.emptyFirst,
        revealFurnishedAt: 0.44,
        flightMs,
        panMs,
        tourCamPos: spec.tourCamPos || null,
        tourCamTarget: spec.tourCamTarget || null,
        fovOverride: isPortrait ? spec.fovPortrait : spec.fovDesktop,
        panAngleRad: isPortrait ? spec.panPortrait : spec.panDesktop
      });
    });

    // 5. Encerramento suave retornando à Planta 3D mobiliada + convite para Etapa 3 (Vídeos & Drone)
    steps.push({
      type: 'move',
      label: 'Explore livremente ou acesse Vídeos & Drone',
      title: 'Planta Baixa 3D',
      dims: '301,45 m² Construídos • 1.201 m² Terreno',
      subtitle: 'Gire a maquete, entre nos ambientes ou toque em "3. Vídeos & Drone"',
      roofVisible: false,
      hidePins: false,
      ensureFurnished: true,
      highlightVideosTab: true,
      playOutroChime: true,
      roomId: 'dollhouse',
      narrationId: '16_encerramento',
      toPos: overviewShot.pos,
      toTarget: overviewShot.target,
      toFov: overviewShot.fov,
      duration: 2400,
      holdMs: Math.max(6000, dEnd - 2400 + 900)
    });

    this.autoTour = {
      steps,
      idx: -1,
      phase: 'idle',
      phaseStart: 0,
      pausedAt: null,
      fromPos: startShot.pos.clone(),
      fromTarget: startShot.target.clone(),
      fromFov: startShot.fov,
      roofShownInStep: false,
      nightTriggeredInStep: false,
      emptyTriggeredInStep: false,
      furnishedRevealedInStep: false,
      narrationStartedInStep: false,
      baseHoldDir: null
    };

    this.tourState = 'playing';
    if (this.tourAudio) {
      this.tourAudio.startAmbientBed();
    }
    this._syncTourPillUI();
    this._advanceAutoTourStep(performance.now());
  }

  pauseCinematicTour(showToast = false) {
    if (this.tourState !== 'playing' || !this.autoTour) return;
    this.tourState = 'paused';
    this.autoTour.pausedAt = performance.now();

    if (this.tourAudio) {
      this.tourAudio.pauseNarration();
    }
    if (this.stateExplorerEl) this.stateExplorerEl.classList.remove('is-autotour-active');

    const curRoom = this.rooms.find(r => r.id === this.currentRoomId);
    const isOrbit = !curRoom || curRoom.isDollhouse || curRoom.orbitMode;
    this._applyControlsLimits(isOrbit);
    if (this.pinsLayer && (!curRoom || !curRoom.isDollhouse || !this._dollhouseRoofAutoShown)) {
      this.pinsLayer.style.opacity = '1';
    }

    this._syncTourPillUI();
    if (showToast) {
      this._showToast('Apresentação pausada • Toque em Play para retomar');
    }
  }

  resumeCinematicTour() {
    if (!this.autoTour || this.tourState !== 'paused') {
      this.startCinematicTour();
      return;
    }

    const now = performance.now();
    const pausedDelta = this.autoTour.pausedAt ? (now - this.autoTour.pausedAt) : 0;
    this.autoTour.phaseStart += pausedDelta;
    this.autoTour.pausedAt = null;
    this.flight = null;
    this.tourState = 'playing';

    // Reaplica limites amplos de voo e restaura o ambiente exato do passo pausado
    this.controls.minDistance = 0.05;
    this.controls.maxDistance = 95.0;
    this.controls.minPolarAngle = 0.04;

    const st = this.autoTour.steps[this.autoTour.idx];
    if (st && st.type === 'room') {
      this.currentRoomId = st.room.id;
      if (this.roofGroup) this.roofGroup.visible = st.room.roofVisible;
      if (this.pinsLayer) this.pinsLayer.style.opacity = '1';
      this._updateRoomHUD(st.room);
      this._rebuildScenePins(st.room);
      if (this.autoTour.phase === 'hold') {
        this.camera.position.copy(this.autoTour.toPos);
        this.camera.fov = this.autoTour.toFov;
        this.camera.updateProjectionMatrix();
      }
    } else if (st) {
      if (this.roofGroup) {
        const showRoof = st.roofVisible || this.autoTour.roofShownInStep;
        this.roofGroup.visible = showRoof;
        this._dollhouseRoofAutoShown = Boolean(showRoof);
      }
      if (this.pinsLayer) {
        this.pinsLayer.style.opacity = (st.hidePins || this.autoTour.roofShownInStep) ? '0' : '1';
      }
      if (this.autoTour.phase === 'hold') {
        this.camera.position.copy(this.autoTour.toPos);
        this.controls.target.copy(this.autoTour.toTarget);
        this.camera.fov = this.autoTour.toFov;
        this.camera.updateProjectionMatrix();
      }
    }

    if (this.stateExplorerEl) this.stateExplorerEl.classList.add('is-autotour-active');
    if (this.tourAudio) {
      this.tourAudio.resumeNarration();
    }
    this._syncTourPillUI();
  }

  stopCinematicTour(showToast = false) {
    this._pendingCinematicStart = false;
    this.autoTour = null;
    this.tourState = 'idle';

    if (this.tourAudio) {
      this.tourAudio.stopAll();
    }
    if (this.stateExplorerEl) this.stateExplorerEl.classList.remove('is-autotour-active');

    const videosBtn = document.getElementById('step-btn-videos');
    if (videosBtn) videosBtn.classList.remove('is-cta-highlight');

    const curRoom = this.rooms.find(r => r.id === this.currentRoomId);
    const isOrbit = !curRoom || curRoom.isDollhouse || curRoom.orbitMode;
    this._applyControlsLimits(isOrbit);
    if (this.pinsLayer && (!curRoom || !curRoom.isDollhouse || !this._dollhouseRoofAutoShown)) {
      this.pinsLayer.style.opacity = '1';
    }
    this._syncTourPillUI();
    if (showToast) {
      this._showToast('Controle livre ativado');
    }
  }

  _advanceAutoTourStep(now) {
    if (!this.autoTour) return;
    this.autoTour.idx += 1;
    if (this.autoTour.idx >= this.autoTour.steps.length) {
      this.stopCinematicTour(false);
      this.goToRoom('dollhouse', true);
      return;
    }

    const st = this.autoTour.steps[this.autoTour.idx];
    const nextSt = this.autoTour.steps[this.autoTour.idx + 1];

    this.autoTour.phase = 'move';
    this.autoTour.phaseStart = now;
    this.autoTour.fromPos = this.camera.position.clone();
    this.autoTour.fromTarget = this.controls.target.clone();
    this.autoTour.fromFov = this.camera.fov;
    this.autoTour.roofShownInStep = false;
    this.autoTour.nightTriggeredInStep = false;
    this.autoTour.emptyTriggeredInStep = false;
    this.autoTour.furnishedRevealedInStep = false;
    this.autoTour.narrationStartedInStep = false;
    this.autoTour.baseHoldDir = null;

    if (this.autoTourLabelEl && st.label) {
      this.autoTourLabelEl.textContent = st.label;
    }

    // Pré-carrega o áudio do PRÓXIMO passo para zero silêncio ou atraso em 4G
    if (this.tourAudio && nextSt && nextSt.narrationId) {
      this.tourAudio.preloadClip(nextSt.narrationId);
    }

    if (st.type === 'room') {
      const room = st.room;
      this.currentRoomId = room.id;
      this._dollhouseRoofAutoShown = false;
      if (this.roofGroup) this.roofGroup.visible = room.roofVisible;
      if (this.pinsLayer) this.pinsLayer.style.opacity = '1';

      // Cômodos mobiliáveis abrem VAZIOS primeiro (exceto banheiros cujas louças/pias ficam fixas!)
      if (st.showEmptyFirst) {
        this.setFurnished(false, true);
        if (this.autoTourLabelEl) {
          this.autoTourLabelEl.textContent = `${room.shortName} • Sem móveis`;
        }
      } else {
        this.setFurnished(true, true);
      }

      if (this.tourAudio) {
        this.tourAudio.playRoomGlide();
      }

      this._updateRoomHUD(room);
      this._rebuildScenePins(room);

      const isOrbit = Boolean(room.isDollhouse || room.orbitMode);
      const roomView = (st.tourCamPos && st.tourCamTarget)
        ? { ...room, camPos: st.tourCamPos, camTarget: st.tourCamTarget }
        : room;
      const { pos: destPos, target: destTarget, fov: respFov } = this._computeResponsiveRoomCamera(roomView, isOrbit);
      const destFov = st.fovOverride || respFov;

      const baseDir = isOrbit
        ? destPos.clone().sub(destTarget)
        : destTarget.clone().sub(destPos);

      // Inicia o voo já apontando para a borda inicial do giro (-halfAngle) para evitar salto quando o pan começa!
      const startAngle = -0.5 * st.panAngleRad;
      const startRotDir = baseDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), startAngle);

      this.autoTour.toPos = isOrbit ? destTarget.clone().add(startRotDir) : destPos;
      this.autoTour.toTarget = isOrbit ? destTarget : destPos.clone().add(startRotDir);
      this.autoTour.toFov = destFov;
      this.autoTour.basePanDir = baseDir;
      this.autoTour.baseCenterPos = destPos;
      this.autoTour.baseCenterTarget = destTarget;
      this.controls.minDistance = 0.05;
      this.controls.maxDistance = 95.0;
    } else {
      if (st.ensureFurnished) {
        this.setFurnished(true, true);
      }
      if (st.roomId === 'dollhouse') {
        const dh = this.rooms[0];
        this.currentRoomId = 'dollhouse';
        this._rebuildScenePins(dh);
        this._updateRoomHUD(dh);
      }
      if (this.titleEl && st.title) this.titleEl.textContent = st.title;
      if (this.dimsEl && st.dims) this.dimsEl.textContent = st.dims;
      if (this.subtitleEl && st.subtitle) this.subtitleEl.textContent = st.subtitle;
      if (this.roofGroup) this.roofGroup.visible = st.roofVisible;
      this._dollhouseRoofAutoShown = Boolean(st.roofVisible);
      if (this.pinsLayer) this.pinsLayer.style.opacity = st.hidePins ? '0' : '1';

      if (st.highlightVideosTab) {
        const videosBtn = document.getElementById('step-btn-videos');
        if (videosBtn) videosBtn.classList.add('is-cta-highlight');
      }
      if (st.playOutroChime && this.tourAudio) {
        this.tourAudio.playOutroChime();
      }

      // Dispara a narração imediatamente nos passos externos / abertura / encerramento
      if (this.tourAudio && st.narrationId) {
        this.autoTour.narrationStartedInStep = true;
        this.tourAudio.playNarration(st.narrationId);
      }

      this.autoTour.toPos = st.toPos.clone();
      this.autoTour.toTarget = st.toTarget.clone();
      this.autoTour.toFov = st.toFov;

      if (st.type === 'orbitArc') {
        const pv = st.pivot;
        const v0 = this.autoTour.fromPos.clone().sub(pv);
        const v1 = st.toPos.clone().sub(pv);
        this.autoTour.arcR0 = Math.hypot(v0.x, v0.z);
        this.autoTour.arcR1 = Math.hypot(v1.x, v1.z);
        this.autoTour.arcA0 = Math.atan2(v0.z, v0.x);
        this.autoTour.arcA1 = Math.atan2(v1.z, v1.x);
        let dA = this.autoTour.arcA1 - this.autoTour.arcA0;
        if (dA < 0) dA += Math.PI * 2;
        if (dA > Math.PI) dA -= Math.PI * 2;
        this.autoTour.arcDelta = dA;
      }
    }
  }

  _tickAutoTour(now) {
    if (!this.autoTour) return;
    const st = this.autoTour.steps[this.autoTour.idx];
    if (!st) return;

    const easeInOut = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);

    if (this.autoTour.phase === 'move') {
      const dur = st.type === 'room' ? st.flightMs : st.duration;
      const rawT = Math.min(1, (now - this.autoTour.phaseStart) / dur);
      const t = easeInOut(rawT);

      if (st.type === 'orbitArc') {
        const ang = this.autoTour.arcA0 + this.autoTour.arcDelta * t;
        const rad = THREE.MathUtils.lerp(this.autoTour.arcR0, this.autoTour.arcR1, t);
        const y = THREE.MathUtils.lerp(this.autoTour.fromPos.y, this.autoTour.toPos.y, t);
        this.camera.position.set(
          st.pivot.x + Math.cos(ang) * rad,
          y,
          st.pivot.z + Math.sin(ang) * rad
        );
      } else {
        this.camera.position.lerpVectors(this.autoTour.fromPos, this.autoTour.toPos, t);
      }

      this.controls.target.lerpVectors(this.autoTour.fromTarget, this.autoTour.toTarget, t);
      this.camera.fov = THREE.MathUtils.lerp(this.autoTour.fromFov, this.autoTour.toFov, t);
      this.camera.updateProjectionMatrix();

      // Para cômodos, inicia a narração aos 38% do voo de entrada (fluido, sem pausas vazias)
      if (st.type === 'room' && st.narrationId && !this.autoTour.narrationStartedInStep && rawT >= 0.38) {
        this.autoTour.narrationStartedInStep = true;
        if (this.tourAudio) {
          this.tourAudio.playNarration(st.narrationId);
        }
      }

      // Mostra o telhado suavemente no meio da descida para a vista externa de jardim/fachada
      if (typeof st.roofShowAt === 'number' && !this.autoTour.roofShownInStep && rawT >= st.roofShowAt) {
        this.autoTour.roofShownInStep = true;
        this._dollhouseRoofAutoShown = true;
        if (this.roofGroup) this.roofGroup.visible = true;
        if (this.pinsLayer) this.pinsLayer.style.opacity = '0';
      }

      // Ativa o Modo Noite com efeito sonoro suave quando chega na frente da casa
      if (typeof st.nightAt === 'number' && !this.autoTour.nightTriggeredInStep && rawT >= st.nightAt) {
        this.autoTour.nightTriggeredInStep = true;
        this.setNightMode(true, false);
        if (this.tourAudio) this.tourAudio.playNightChime();
      }

      // Oculta os móveis na Planta Geral preparando a demonstração "Vazio -> Mobiliado"
      if (typeof st.emptyAt === 'number' && !this.autoTour.emptyTriggeredInStep && rawT >= st.emptyAt) {
        this.autoTour.emptyTriggeredInStep = true;
        this.setFurnished(false, true);
      }

      if (rawT >= 1) {
        this.autoTour.phase = 'hold';
        this.autoTour.phaseStart = now;
        if (st.exteriorPanRad) {
          this.autoTour.baseHoldDir = this.autoTour.toPos.clone().sub(this.autoTour.toTarget);
        }
      }
    } else if (this.autoTour.phase === 'hold') {
      const holdDur = st.type === 'room' ? st.panMs : (st.holdMs || 1000);
      const rawT = Math.min(1, (now - this.autoTour.phaseStart) / holdDur);
      const t = easeInOut(rawT);

      if (st.type === 'room') {
        const split = st.revealFurnishedAt || 0.44;
        // Revela os móveis na metade do giro dentro do cômodo com efeito sonoro sutil!
        if (st.showEmptyFirst && !this.autoTour.furnishedRevealedInStep && rawT >= split) {
          this.autoTour.furnishedRevealedInStep = true;
          this.setFurnished(true, true);
          if (this.tourAudio) this.tourAudio.playFurnitureReveal();
          if (this.autoTourLabelEl) {
            this.autoTourLabelEl.textContent = `${st.room.shortName} • Mobiliado`;
          }
          this._showToast('Sugestão mobiliada');
        }

        // Varredura completa IDA E VOLTA em cômodos mobiliáveis (mostra 100% do ambiente VAZIO e 100% MOBILIADO!)
        // Em banheiros (fixos), varredura contínua lenta cobrindo todo o arco amplo de 148°-166°!
        let sweepU;
        if (st.showEmptyFirst) {
          if (rawT < split) {
            sweepU = easeInOut(rawT / split); // 0 -> 1 (-half -> +half vazio)
          } else {
            sweepU = 1 - easeInOut((rawT - split) / (1 - split)); // 1 -> 0 (+half -> -half mobiliado)
          }
        } else {
          sweepU = t; // 0 -> 1 varredura completa contínua nos banheiros
        }

        const angle = (sweepU - 0.5) * st.panAngleRad;
        const rotVec = this.autoTour.basePanDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
        if (st.room.orbitMode) {
          this.camera.position.copy(this.autoTour.baseCenterTarget).add(rotVec);
        } else {
          this.controls.target.copy(this.autoTour.baseCenterPos).add(rotVec);
        }
      } else if (st.exteriorPanRad && this.autoTour.baseHoldDir) {
        // Leve deslocamento orbital nas fachadas (mantém a cena viva durante a narração!)
        const angle = (t - 0.5) * st.exteriorPanRad;
        const rotVec = this.autoTour.baseHoldDir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
        this.camera.position.copy(this.autoTour.toTarget).add(rotVec);
      }

      if (rawT >= 1) {
        this._advanceAutoTourStep(now);
      }
    }
  }

  _updateAutoRoof() {
    if (this.tourState === 'playing' || this.currentRoomId !== 'dollhouse' || this.flight || !this.roofGroup || !this.controls) return;
    const polar = this.controls.getPolarAngle();
    // Histerese suave: inclinando a câmera baixo (~66°+, vista de rua/fachada) mostra o telhado e oculta os pins internos;
    // subindo a câmera de volta (~61°-, planta de cima) oculta o telhado e restaura os pins!
    if (!this._dollhouseRoofAutoShown && polar > 1.15) {
      this._dollhouseRoofAutoShown = true;
      this.roofGroup.visible = true;
      if (this.pinsLayer) this.pinsLayer.style.opacity = '0';
    } else if (this._dollhouseRoofAutoShown && polar < 1.05) {
      this._dollhouseRoofAutoShown = false;
      this.roofGroup.visible = false;
      if (this.pinsLayer) this.pinsLayer.style.opacity = '1';
    }
  }

  _updateLightingTransition() {
    const diff = this.lightLerp.target - this.lightLerp.current;
    if (Math.abs(diff) < 0.002) return;
    this.lightLerp.current += diff * 0.07;
    const t = this.lightLerp.current;

    const daySky = new THREE.Color(0xcbdced);
    const nightSky = new THREE.Color(0x0b1222);
    const curSky = daySky.lerp(nightSky, t);
    this.scene.background.copy(curSky);
    this.scene.fog.color.copy(curSky);
    if (this.skyDome) {
      this.skyDome.visible = t < 0.45;
    }

    const daySun = new THREE.Color(0xffe9c8);
    const nightMoon = new THREE.Color(0x6b8cc7);
    this.sunLight.color.copy(daySun.lerp(nightMoon, t));
    this.sunLight.intensity = THREE.MathUtils.lerp(1.50, 0.28, t);

    this.hemiLight.intensity = THREE.MathUtils.lerp(0.44, 0.18, t);
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.34, 0.16, t);
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(0.88, 1.04, t);

    const ptIntensity = THREE.MathUtils.lerp(0.42, 3.3, t);
    for (const pt of this.interiorPointLights) {
      pt.intensity = ptIntensity;
    }

    const emStrength = THREE.MathUtils.lerp(1.1, 4.2, t);
    for (const mesh of this.emissiveMeshes) {
      if (mesh.material && 'emissiveIntensity' in mesh.material) {
        mesh.material.emissiveIntensity = emStrength;
      }
    }
  }

  _showToast(message) {
    if (!this.toastEl) return;
    this.toastEl.textContent = message;
    this.toastEl.classList.add('is-visible');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.toastEl.classList.remove('is-visible');
    }, 2400);
  }

  _onKeyDown(e) {
    if (this.isPaused) return;
    const idx = this.rooms.findIndex(r => r.id === this.currentRoomId);
    if (e.key === 'ArrowRight') {
      this.goToRoom(this.rooms[(idx + 1) % this.rooms.length].id);
    } else if (e.key === 'ArrowLeft') {
      this.goToRoom(this.rooms[(idx - 1 + this.rooms.length) % this.rooms.length].id);
    }
  }

  _animate() {
    if (this.isPaused) return;
    this.animFrameId = requestAnimationFrame(() => this._animate());

    if (this.tourState === 'playing' && this.autoTour) {
      this._tickAutoTour(performance.now());
    } else if (this.flight) {
      const now = performance.now();
      const rawT = Math.min(1, (now - this.flight.startTime) / this.flight.duration);
      const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

      this.camera.position.lerpVectors(this.flight.fromPos, this.flight.toPos, t);
      this.controls.target.lerpVectors(this.flight.fromTarget, this.flight.toTarget, t);
      this.camera.fov = THREE.MathUtils.lerp(this.flight.fromFov, this.flight.toFov, t);
      this.camera.updateProjectionMatrix();

      if (rawT >= 1) {
        const wasDollhouse = this.flight.isDollhouseDest;
        this.flight = null;
        this._applyControlsLimits(wasDollhouse);
      }
    }

    this._updateLightingTransition();
    this.controls.update();
    this._updateAutoRoof();
    this._updateProjectedPins();
    this.renderer.render(this.scene, this.camera);
  }

  pause() {
    this.stopCinematicTour(false);
    this.isPaused = true;
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
  }

  resume() {
    if (!this.isInitialized) {
      this.init();
      return;
    }
    this._syncTourPillUI();
    if (!this.isPaused) return;
    this.isPaused = false;
    this._onResize();
    this._animate();
  }

  _onResize() {
    if (!this.renderer || !this.camera || !this.container) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }
}
