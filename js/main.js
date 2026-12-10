/**
 * ============================================================================
 * ORQUESTRADOR PRINCIPAL (VISITA CINEMATOGRÁFICA GUIADA) - RESIDÊNCIA AURIFLAMA 8.0
 * Fluxo linear minimalista de 3 etapas:
 *   1. Vista Aérea 360° (mergulho com zoom sobre a casa)
 *   -> 2. Maquete 3D (apresentação automática cinematográfica dos cômodos)
 *   -> 3. Vídeos & Drone (com Fachada & Pontos integrados)
 * ============================================================================
 */

import { APP_CONFIG } from './config.js?v=9.9';
import { StateMachine, STATES } from './state-machine.js?v=9.9';
import { Scene360 } from './scene-360.js?v=9.9';
import { House3DExplorer } from './scene-3d-house.js?v=9.9';
import { HotspotsManager } from './hotspots.js?v=9.9';
import { VideoPlayerManager } from './video-manager.js?v=9.9';
import { TourAudioEngine } from './tour-audio.js?v=9.9';
import { generateFacadeFallbackDataUrl } from './media-fallback.js?v=9.9';

class RealEstateSPA {
  constructor() {
    this.fsm = null;
    this.scene360 = null;
    this.house3D = null;
    this.hotspotsManager = null;
    this.videoManager = null;
    this.tourAudio = null;

    this.isDivingTo3D = false;
    this.waitingFor3DBeforeDive = false;
    this.visitedSteps = new Set(['aerial']);
  }

  init() {
    console.log('%c[Residência Auriflama 9.0] Inicializando Visita Imersiva com Narração IA...', 'color: #ffffff; font-size: 13px; font-weight: bold;');

    this.fsm = new StateMachine();
    this.tourAudio = new TourAudioEngine();
    this.tourAudio.loadManifest();

    this._initFacade();
    this._initVideoPlayer();
    this._initExplorer3D();
    this._initScene360();
    this._bindStateTransitions();
    this._bindUiActions();
    this._setupDevCalibrationToggle();

    // Inicia na Etapa 1 (Vista Aérea 360° Cinematográfica — 60 FPS limpo sem concorrência de pré-carga)
    this.fsm.goTo(STATES.HERO);
    this._syncGuidedUI('aerial');
  }

  _initScene360() {
    const canvasContainer = document.getElementById('webgl-canvas-container');
    const heroCard = document.getElementById('guided-hero-card');

    this.scene360 = new Scene360(
      canvasContainer,
      APP_CONFIG,
      () => {
        if (heroCard && !this.isDivingTo3D) {
          heroCard.classList.add('is-visible');
        }
        // IMPORTANTE: NÃO rodamos init()/parse()/compile() do 3D aqui na tela 360°,
        // pois compilar 140 materiais PBR trava a thread principal bem na hora em que
        // o usuário clica em "Começar Visita"! Mantemos apenas o download de rede em RAM!
      },
      () => {
        // Assim que a foto 360° sobe na GPU, inicia APENAS o download de rede do GLB em RAM
        // (100% assíncrono fora da thread principal -> 60fps lisos na tela 360°!)
        setTimeout(() => {
          if (this.house3D) {
            this.house3D.prefetchModelBytes().catch(() => {});
          }
        }, 300);
      }
    );

    this.scene360.init(APP_CONFIG.media.photo360Aerial);
  }

  _initExplorer3D() {
    const canvas3D = document.getElementById('explorer-3d-canvas');
    this.house3D = new House3DExplorer(canvas3D, APP_CONFIG, {
      tourAudio: this.tourAudio,
      onLoadProgress: (progress) => {
        this._updateHeroLoadProgressUI(progress);
      },
      onOpenRealVideo: (videoId) => {
        this.fsm.goTo(STATES.VIDEO, { videoId });
      }
    });
  }

  _updateHeroLoadProgressUI(progress) {
    const pctText = progress.error ? 'Erro' : `${progress.pct}%`;
    const stageText = progress.error || progress.stage;
    let metaText = 'A visita começará automaticamente';

    if (progress.error) {
      metaText = 'Verifique sua conexão e recarregue a página';
    } else if (progress.isReady) {
      metaText = 'Abrindo Maquete 3D...';
    } else if (progress.pct >= 94) {
      metaText = 'Preparando luzes e reflexos 3D • Quase lá!';
    } else if (progress.pct >= 78) {
      metaText = 'Carregando texturas em alta definição...';
    } else if (progress.pct >= 62) {
      metaText = 'Montando estrutura e móveis 3D...';
    } else if (progress.loadedMB > 0) {
      const loadedStr = progress.loadedMB.toFixed(1).replace('.', ',');
      const totalStr = progress.totalMB.toFixed(1).replace('.', ',');
      metaText = `${loadedStr} de ${totalStr} MB • A visita começará automaticamente`;
    }

    // Atualiza tanto o card inicial quanto o overlay Liquid Glass no fim do mergulho 360°
    [
      ['hero-load-bar', 'hero-load-percent', 'hero-load-stage', 'hero-load-meta'],
      ['dive-load-bar', 'dive-load-percent', 'dive-load-stage', 'dive-load-meta']
    ].forEach(([barId, pctId, stageId, metaId]) => {
      const barEl = document.getElementById(barId);
      const pctEl = document.getElementById(pctId);
      const stageEl = document.getElementById(stageId);
      const metaEl = document.getElementById(metaId);
      if (barEl) barEl.style.width = `${progress.pct}%`;
      if (pctEl) pctEl.textContent = pctText;
      if (stageEl) stageEl.textContent = stageText;
      if (metaEl) metaEl.textContent = metaText;
    });
  }

  _initFacade() {
    const facadeImg = document.getElementById('facade-image');
    const hotspotsLayer = document.getElementById('hotspots-layer');

    facadeImg.onerror = () => {
      facadeImg.src = generateFacadeFallbackDataUrl();
    };
    facadeImg.src = APP_CONFIG.media.facadeImage;

    this.hotspotsManager = new HotspotsManager(
      hotspotsLayer,
      APP_CONFIG.hotspots,
      APP_CONFIG.media.videos,
      (videoId) => {
        const vidCfg = APP_CONFIG.media.videos[videoId];
        if (vidCfg && vidCfg.open3D) {
          this.hotspotsManager.markVisited(videoId);
          this.goToStep('3d');
        } else {
          this.fsm.goTo(STATES.VIDEO, { videoId });
        }
      }
    );

    this.hotspotsManager.render();
  }

  _initVideoPlayer() {
    const videoWrapper = document.getElementById('video-cinema-wrapper');
    this.videoManager = new VideoPlayerManager(
      videoWrapper,
      APP_CONFIG.media.videos,
      () => {
        this.fsm.returnFromVideo();
      },
      {
        playlist: APP_CONFIG.media.videoPlaylist || [],
        onVideoChange: (_videoId, videoData) => {
          if (videoData && videoData.title) {
            document.title = `${videoData.title} | Residência Auriflama`;
          }
        }
      }
    );
  }

  /**
   * Navegação unificada entre as 3 etapas da Visita Guiada
   * @param {'aerial'|'3d'|'videos'|'facade'} stepKey
   * @param {Object} options
   */
  goToStep(stepKey, options = {}) {
    const heroCard = document.getElementById('guided-hero-card');
    const diveOverlay = document.getElementById('dive-3d-progress-overlay');

    if (stepKey !== 'aerial') {
      this.waitingFor3DBeforeDive = false;
      if (heroCard) heroCard.classList.remove('is-loading-3d');
      if (diveOverlay) diveOverlay.classList.remove('is-visible');
      if (this.house3D) this.house3D.setDeferHeavyWork(false);
    }

    if (stepKey === 'aerial') {
      this.isDivingTo3D = false;
      this.waitingFor3DBeforeDive = false;
      if (diveOverlay) diveOverlay.classList.remove('is-visible');
      if (this.house3D) this.house3D.setDeferHeavyWork(false);
      if (this.scene360) this.scene360.resetAerialView();
      if (this.fsm.getCurrentState() !== STATES.HERO) {
        this.fsm.goTo(STATES.HERO);
      }
      if (heroCard) {
        heroCard.classList.remove('is-loading-3d');
        heroCard.classList.add('is-visible');
      }
      this._syncGuidedUI('aerial');
      return;
    }

    if (stepKey === 'facade') {
      this.fsm.goTo(STATES.FACADE);
      this._syncGuidedUI('facade');
      return;
    }

    if (stepKey === '3d') {
      this.fsm.goTo(STATES.EXPLORER_3D, { autoTour: Boolean(options.autoTour) });
      this._syncGuidedUI('3d');
      return;
    }

    if (stepKey === 'videos') {
      const firstId = (APP_CONFIG.media.videoPlaylist && APP_CONFIG.media.videoPlaylist[0]?.id) || 'fachada_varanda';
      this.fsm.goTo(STATES.VIDEO, { videoId: firstId });
      this._syncGuidedUI('videos');
    }
  }

  /**
   * Sequência "Começar Visita":
   * 1. Mergulha suavemente sobre a casa a 60 FPS (sem travar no meio do zoom)
   * 2. Se a Maquete 3D já estiver 100% carregada e aquecida na GPU -> mescla na hora (0ms freeze!)
   * 3. Se ainda estiver baixando, montando ou compilando shaders GPU -> exibe a barra
   *    Liquid Glass de progresso real sobre o último frame do mergulho até atingir 100%
   *    e então entra direto na Maquete 3D!
   */
  startGuidedVisitFromAerial() {
    if (this.isDivingTo3D || this.waitingFor3DBeforeDive) return;
    this.isDivingTo3D = true;

    // Libera áudio imediatamente no gesto do usuário (exigido no iOS/Android Safari)
    if (this.tourAudio) {
      this.tourAudio.unlock();
      this.tourAudio.preloadClip('01_abertura_planta');
      this.tourAudio.playDiveWhoosh();
    }

    const heroCard = document.getElementById('guided-hero-card');
    const diveOverlay = document.getElementById('dive-3d-progress-overlay');
    if (heroCard) {
      heroCard.classList.remove('is-loading-3d', 'is-visible');
    }

    // Mantém o mergulho 360° liso a 60fps adiando parse/compile pesados pelos 1.75s do zoom
    // (o download de rede via fetch continua correndo em paralelo em segundo plano!)
    if (this.house3D && !this.house3D.isLoaded) {
      this.house3D.setDeferHeavyWork(true);
      this.house3D.prefetchModelBytes().catch(() => {});
    }

    let handoffDone = false;

    if (this.scene360) {
      this.scene360.diveIntoHouse(
        () => {
          // Aos 86% do mergulho: se o 3D já está 100% pronto e aquecido na GPU, faz o crossfade na hora!
          if (!this.house3D || this.house3D.isLoaded) {
            handoffDone = true;
            this.goToStep('3d', { autoTour: true });
          } else if (diveOverlay) {
            // Ainda está carregando/compilando -> exibe progresso real Liquid Glass sobre o frame aéreo!
            this._updateHeroLoadProgressUI(this.house3D.loadProgress);
            diveOverlay.classList.add('is-visible');
          }
        },
        () => {
          this.isDivingTo3D = false;

          if (handoffDone) {
            if (this.fsm.getCurrentState() !== STATES.HERO && this.scene360) {
              this.scene360.pause();
            }
            return;
          }

          // Pausa o loop 360° no último frame exato do mergulho para liberar 100% da GPU para o 3D
          if (this.scene360) {
            this.scene360.pause();
          }

          if (!this.house3D || this.house3D.isLoaded) {
            if (diveOverlay) diveOverlay.classList.remove('is-visible');
            this.goToStep('3d', { autoTour: true });
            return;
          }

          // Garante o overlay visível, aguarda o navegador pintar o card Liquid Glass com certeza
          // e só então inicializa o motor 3D com progresso real passo a passo (0% -> 100%)!
          this.waitingFor3DBeforeDive = true;
          this._updateHeroLoadProgressUI(this.house3D.loadProgress);
          if (diveOverlay) diveOverlay.classList.add('is-visible');

          requestAnimationFrame(() => {
            setTimeout(() => {
              if (!this.waitingFor3DBeforeDive) return;
              this.house3D.setDeferHeavyWork(false);
              this.house3D.whenReady()
                .then(() => {
                  if (!this.waitingFor3DBeforeDive) return;
                  this.waitingFor3DBeforeDive = false;
                  setTimeout(() => {
                    if (diveOverlay) diveOverlay.classList.remove('is-visible');
                    if (this.fsm.getCurrentState() === STATES.HERO) {
                      this.goToStep('3d', { autoTour: true });
                    }
                  }, 180);
                })
                .catch(() => {
                  this.waitingFor3DBeforeDive = false;
                  setTimeout(() => {
                    if (diveOverlay) diveOverlay.classList.remove('is-visible');
                    if (heroCard && this.fsm.getCurrentState() === STATES.HERO) {
                      heroCard.classList.add('is-visible');
                    }
                  }, 2400);
                });
            }, 140);
          });
        }
      );
    } else {
      this.isDivingTo3D = false;
      if (this.house3D) this.house3D.setDeferHeavyWork(false);
      this.goToStep('3d', { autoTour: true });
    }
  }

  _syncGuidedUI(activeStep) {
    // Fachada é sub-visão integrada à Etapa 3 (Vídeos & Drone)
    const stepperKey = activeStep === 'facade' ? 'videos' : activeStep;
    this.visitedSteps.add(stepperKey);

    const topBar = document.getElementById('guided-top-bar');
    if (topBar) {
      topBar.classList.toggle('is-hidden', activeStep === 'videos');
    }

    const titles = {
      aerial: 'Vista Aérea 360° | Residência Auriflama',
      facade: 'Fachada & Voos de Drone | Residência Auriflama',
      '3d': 'Maquete 3D Interativa | Residência Auriflama',
      videos: 'Vídeos & Drone | Residência Auriflama'
    };
    if (titles[activeStep]) {
      document.title = titles[activeStep];
    }

    document.querySelectorAll('.guided-step-btn').forEach((btn) => {
      const step = btn.dataset.step;
      const isActive = step === stepperKey;
      const isDone = this.visitedSteps.has(step) && !isActive;

      btn.classList.toggle('is-active', isActive);
      btn.classList.toggle('is-done', isDone);

      if (isActive) {
        btn.setAttribute('aria-current', 'step');
        btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      } else {
        btn.removeAttribute('aria-current');
      }
    });
  }

  _bindStateTransitions() {
    this.fsm.on('exit', ({ state }) => {
      if (state === STATES.HERO && this.scene360 && !this.isDivingTo3D) {
        this.scene360.pause();
      }
      if (state === STATES.EXPLORER_3D && this.house3D) {
        this.house3D.pause();
      }
      if (state === STATES.VIDEO && this.videoManager) {
        this.videoManager.unloadVideo();
      }
    });

    this.fsm.on('enter', ({ state, payload }) => {
      if (state === STATES.HERO && this.scene360) {
        this.scene360.resume();
        this._syncGuidedUI('aerial');
      }

      if (state === STATES.FACADE) {
        this._syncGuidedUI('facade');
      }

      if (state === STATES.EXPLORER_3D && this.house3D) {
        this.house3D.resume();
        if (payload && payload.autoTour) {
          this.house3D.startCinematicTour();
        } else if (payload && payload.roomId) {
          this.house3D.goToRoom(payload.roomId);
        }
        this._syncGuidedUI('3d');
      }

      if (state === STATES.VIDEO && payload && payload.videoId) {
        if (this.fsm.returnStateAfterVideo === STATES.FACADE) {
          this.hotspotsManager.markVisited(payload.videoId);
        }
        const backLabel = document.getElementById('btn-return-video-label');
        if (backLabel) {
          const ret = this.fsm.returnStateAfterVideo;
          if (ret === STATES.EXPLORER_3D) {
            backLabel.textContent = 'Voltar para a Maquete 3D';
          } else if (ret === STATES.FACADE) {
            backLabel.textContent = 'Voltar para a Fachada';
          } else {
            backLabel.textContent = 'Voltar para a Visita';
          }
        }
        this._syncGuidedUI('videos');
        this.videoManager.loadAndPlay(payload.videoId);
      }
    });
  }

  _bindUiActions() {
    // Stepper Global (3 etapas)
    document.querySelectorAll('.guided-step-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const step = btn.dataset.step;
        if (step) this.goToStep(step);
      });
    });

    // Botão "Começar Visita" na Vista Aérea -> Mergulho com zoom na casa + Tour 3D Automático!
    const btnHeroNext = document.getElementById('btn-hero-next');
    if (btnHeroNext) {
      btnHeroNext.addEventListener('click', () => {
        this.startGuidedVisitFromAerial();
      });
    }

    // Botão Próxima Etapa no Explorador 3D (Etapa 2 -> Etapa 3 Vídeos & Drone)
    const btn3dNextChapter = document.getElementById('btn-3d-next-chapter');
    if (btn3dNextChapter) {
      btn3dNextChapter.addEventListener('click', () => this.goToStep('videos'));
    }
  }

  /**
   * Mantém o Modo Ajuste/Calibração de Hotspots oculto do comprador comum.
   * Só aparece com ?calibrar=1 na URL ou pressionando Ctrl + Shift + C.
   */
  _setupDevCalibrationToggle() {
    const btnCalibration = document.getElementById('btn-calibration-mode');
    const bannerCalibration = document.getElementById('calibration-hud-banner');
    const btnCopyCoords = document.getElementById('btn-copy-coords');
    let isCalibrating = false;

    const params = new URLSearchParams(window.location.search);
    if (params.get('calibrar') === '1' && btnCalibration) {
      btnCalibration.classList.add('is-dev-visible');
    }

    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.shiftKey && (e.key === 'C' || e.key === 'c')) {
        if (btnCalibration) {
          btnCalibration.classList.toggle('is-dev-visible');
        }
      }
    });

    if (btnCalibration) {
      btnCalibration.addEventListener('click', () => {
        isCalibrating = !isCalibrating;
        this.hotspotsManager.setCalibrationMode(isCalibrating);
        btnCalibration.classList.toggle('is-active', isCalibrating);
        const spanText = btnCalibration.querySelector('span');
        if (spanText) spanText.textContent = isCalibrating ? 'Modo Ajuste: ATIVO' : 'Modo Ajuste: OFF';
        if (bannerCalibration) bannerCalibration.classList.toggle('is-visible', isCalibrating);
      });
    }

    if (btnCopyCoords) {
      btnCopyCoords.addEventListener('click', () => {
        const jsonStr = JSON.stringify(this.hotspotsManager.getCoordinatesSummary(), null, 2);
        navigator.clipboard.writeText(jsonStr).then(() => {
          btnCopyCoords.textContent = '✓ Copiado!';
          setTimeout(() => { btnCopyCoords.textContent = 'Copiar Coordenadas'; }, 2500);
        }).catch(() => alert(jsonStr));
      });
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const app = new RealEstateSPA();
  app.init();
});
