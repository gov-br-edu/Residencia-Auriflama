/**
 * ============================================================================
 * GERENCIADOR DE HOTSPOTS DA FACHADA - CASA AURIFLAMA
 * 
 * Funcionalidades:
 * 1. Coordenadas separadas e responsivas para Desktop e Mobile (iPhone / Android)
 * 2. Mobile First: no mobile exibe somente os ícones pulsantes elegantes
 * 3. Estado "Visto" (Check verde + semi-transparência ao retornar do vídeo)
 * 4. MODO CALIBRAÇÃO (Drag & Drop com coordenadas X% e Y% em tempo real)
 * ============================================================================
 */

function getIconSvg(iconName) {
  switch (iconName) {
    case 'door-open':
      return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21h18M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M14 12v.01"/></svg>`;
    case 'compass':
      return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>`;
    case 'navigation':
      return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>`;
    case 'map-pin':
    default:
      return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>`;
  }
}

export class HotspotsManager {
  /**
   * @param {HTMLElement} layerElement Contêiner absoluto onde os hotspots serão injetados
   * @param {Array} hotspotsConfig Lista de hotspots vindos de config.js
   * @param {Object} videosConfig Metadados dos vídeos
   * @param {Function} onSelectHotspot Callback disparado ao clicar num hotspot
   */
  constructor(layerElement, hotspotsConfig, videosConfig, onSelectHotspot) {
    this.layer = layerElement;
    this.hotspotsConfig = hotspotsConfig;
    this.videosConfig = videosConfig;
    this.onSelectHotspot = onSelectHotspot;

    this.renderedItems = new Map();
    this.visitedSet = new Set();
    this.isCalibrationMode = false;

    // Estado do Drag & Drop
    this.draggedItem = null;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.hasMoved = false;

    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onResize = this._onResize.bind(this);

    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
    window.addEventListener('resize', this._onResize);
  }

  /**
   * Retorna as coordenadas apropriadas para o dispositivo atual (Mobile ou Desktop)
   */
  _getSpotCoords(spot) {
    const isMobile = window.innerWidth <= 768;
    if (isMobile && spot.mobile) {
      return spot.mobile;
    }
    if (!isMobile && spot.desktop) {
      return spot.desktop;
    }
    return { x: spot.x || 50, y: spot.y || 50 };
  }

  /**
   * Renderiza todos os hotspots no DOM
   */
  render() {
    this.layer.innerHTML = '';
    this.renderedItems.clear();

    this.hotspotsConfig.forEach((spot) => {
      const videoMeta = this.videosConfig[spot.videoId] || {};
      const hotspotEl = this._createHotspotElement(spot, videoMeta);
      this.layer.appendChild(hotspotEl);
      this.renderedItems.set(spot.videoId, { element: hotspotEl, spot });
    });
  }

  /**
   * Atualiza as posições dos hotspots dinamicamente (ex: redimensionamento de janela ou rotação)
   */
  updatePositions() {
    this.renderedItems.forEach(({ element, spot }) => {
      const coords = this._getSpotCoords(spot);
      element.style.left = `${coords.x}%`;
      element.style.top = `${coords.y}%`;
      const xEl = element.querySelector('.coord-val-x');
      const yEl = element.querySelector('.coord-val-y');
      if (xEl) xEl.textContent = `${coords.x}%`;
      if (yEl) yEl.textContent = `${coords.y}%`;
    });
  }

  _onResize() {
    this.updatePositions();
  }

  /**
   * Marca um hotspot como "Visto" (verde + semi-transparente)
   * @param {string} videoId
   */
  markVisited(videoId) {
    this.visitedSet.add(videoId);
    const item = this.renderedItems.get(videoId);
    if (item && item.element) {
      item.element.classList.add('is-visited');
      const tagline = item.element.querySelector('.hud-badge-tagline');
      if (tagline) {
        tagline.innerHTML = `✓ VISTO • ${item.spot.tagline || ''}`;
      }
    }
  }

  /**
   * Ativa ou desativa o Modo de Calibração / Ajuste com visualização de coordenadas
   */
  setCalibrationMode(enabled) {
    this.isCalibrationMode = enabled;
    if (enabled) {
      this.layer.classList.add('is-calibrating');
      console.log('%c[Hotspots] Modo Calibração ATIVADO. Arraste os botões para reposicionar.', 'color: #10b981; font-weight: bold;');
    } else {
      this.layer.classList.remove('is-calibrating');
      console.log('[Hotspots] Modo Calibração desativado.');
    }
  }

  /**
   * Retorna um resumo em texto/JSON das posições atuais (separadas por desktop e mobile)
   */
  getCoordinatesSummary() {
    const summary = {
      desktop: {},
      mobile: {}
    };

    this.renderedItems.forEach((data, videoId) => {
      summary.desktop[videoId] = {
        label: data.spot.label,
        x: data.spot.desktop ? data.spot.desktop.x : data.spot.x,
        y: data.spot.desktop ? data.spot.desktop.y : data.spot.y
      };
      summary.mobile[videoId] = {
        label: data.spot.label,
        x: data.spot.mobile ? data.spot.mobile.x : data.spot.x,
        y: data.spot.mobile ? data.spot.mobile.y : data.spot.y
      };
    });

    return summary;
  }

  /**
   * Cria a estrutura DOM completa de uma cápsula HUD individual
   */
  _createHotspotElement(spot, videoMeta) {
    const coords = this._getSpotCoords(spot);

    const item = document.createElement('div');
    item.className = 'hotspot-item';
    item.style.left = `${coords.x}%`;
    item.style.top = `${coords.y}%`;
    item.dataset.videoId = spot.videoId;

    if (this.visitedSet.has(spot.videoId)) {
      item.classList.add('is-visited');
    }

    item.setAttribute('role', 'button');
    item.setAttribute('tabindex', '0');
    item.setAttribute('aria-label', `${spot.label}: ${spot.tagline}`);

    const iconSvg = getIconSvg(spot.icon);

    item.innerHTML = `
      <div class="hud-capsule-btn">
        <span class="hud-radar-glow"></span>
        <span class="hud-radar-glow-outer"></span>
        <div class="hud-badge-icon">
          ${iconSvg}
          <span class="hud-visited-check-icon">✓</span>
        </div>
        <div class="hud-badge-info">
          <span class="hud-badge-tagline">${this.visitedSet.has(spot.videoId) ? '✓ VISTO' : (spot.tagline || 'Explorar')}</span>
          <span class="hud-badge-title">${spot.label}</span>
        </div>
        <div class="hud-badge-play">
          <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
            <polygon points="5 3 19 12 5 21 5 3"/>
          </svg>
        </div>
      </div>
      <!-- Badge de Coordenada visível em modo calibração ou arrasto -->
      <div class="hud-coord-pill">
        <span>X: <strong class="coord-val-x">${coords.x}%</strong></span>
        <span class="coord-divider">•</span>
        <span>Y: <strong class="coord-val-y">${coords.y}%</strong></span>
      </div>
    `;

    // Inicia arrasto com suporte a Touch e Mouse
    item.addEventListener('pointerdown', (e) => {
      this.draggedItem = item;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.hasMoved = false;
      item.classList.add('is-dragging');
    });

    // Clique comum para abrir vídeo (somente se não foi arrastado)
    item.addEventListener('click', (e) => {
      if (this.hasMoved) {
        e.stopPropagation();
        return;
      }

      if (!this.isCalibrationMode) {
        this.markVisited(spot.videoId);
        if (typeof this.onSelectHotspot === 'function') {
          this.onSelectHotspot(spot.videoId);
        }
      }
    });

    // Suporte a teclado
    item.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.markVisited(spot.videoId);
        if (typeof this.onSelectHotspot === 'function') {
          this.onSelectHotspot(spot.videoId);
        }
      }
    });

    return item;
  }

  // ==========================================================================
  // MECÂNICA DE ARRASTO E ATUALIZAÇÃO DE COORDENADAS RELATIVAS
  // ==========================================================================
  _onPointerMove(e) {
    if (!this.draggedItem) return;

    const deltaX = Math.abs(e.clientX - this.dragStartX);
    const deltaY = Math.abs(e.clientY - this.dragStartY);

    if (deltaX > 6 || deltaY > 6) {
      this.hasMoved = true;
    }

    const rect = this.layer.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    // Converte posição do cursor para porcentagem (0 a 100%) dentro da fachada
    let percentX = ((e.clientX - rect.left) / rect.width) * 100;
    let percentY = ((e.clientY - rect.top) / rect.height) * 100;

    // Limites de segurança para não sumir da tela
    percentX = Math.max(3, Math.min(97, Math.round(percentX)));
    percentY = Math.max(4, Math.min(96, Math.round(percentY)));

    this.draggedItem.style.left = `${percentX}%`;
    this.draggedItem.style.top = `${percentY}%`;

    // Atualiza objeto em memória respeitando o dispositivo (Mobile ou Desktop)
    const isMobile = window.innerWidth <= 768;
    const videoId = this.draggedItem.dataset.videoId;
    const data = this.renderedItems.get(videoId);

    if (data) {
      if (isMobile) {
        if (!data.spot.mobile) data.spot.mobile = {};
        data.spot.mobile.x = percentX;
        data.spot.mobile.y = percentY;
      } else {
        if (!data.spot.desktop) data.spot.desktop = {};
        data.spot.desktop.x = percentX;
        data.spot.desktop.y = percentY;
      }
    }

    // Atualiza badge de coordenadas em tempo real
    const xEl = this.draggedItem.querySelector('.coord-val-x');
    const yEl = this.draggedItem.querySelector('.coord-val-y');
    if (xEl) xEl.textContent = `${percentX}%`;
    if (yEl) yEl.textContent = `${percentY}%`;
  }

  _onPointerUp() {
    if (this.draggedItem) {
      this.draggedItem.classList.remove('is-dragging');
      this.draggedItem = null;
    }
  }

  destroy() {
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    window.removeEventListener('resize', this._onResize);
    this.layer.innerHTML = '';
    this.renderedItems.clear();
  }
}
