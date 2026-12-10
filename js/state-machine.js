/**
 * ============================================================================
 * GERENCIADOR DE ESTADOS (FINITE STATE MACHINE) - CASA AURIFLAMA 3.0
 * Controla o ciclo de vida dos 4 Estados com gerenciamento estrito de GPU:
 *   HERO -> EXPLORER_3D (Maquete + Interior) <-> FACADE <-> VIDEO
 * ============================================================================
 */

export const STATES = {
  HERO: 'HERO',               // Estado 1: Abertura 360° (Aéreo Tiny Planet + Varanda 360°)
  EXPLORER_3D: 'EXPLORER_3D', // Estado 2: Maquete 3D Blender + Tour Interior Interativo
  FACADE: 'FACADE',           // Estado 3: Hub Interativo da Fachada & Voos de Drone
  VIDEO: 'VIDEO'              // Estado 4: Player de Vídeo Dinâmico (Drone ou Cômodo Real)
};

export class StateMachine {
  constructor() {
    this.currentState = null;
    this.previousState = null;
    this.returnStateAfterVideo = STATES.EXPLORER_3D;
    this.subscribers = new Map();

    this.elements = {
      hero: document.getElementById('state-hero'),
      explorer3d: document.getElementById('state-explorer-3d'),
      facade: document.getElementById('state-facade'),
      video: document.getElementById('state-video')
    };

    this._bindHistory();
  }

  on(event, callback) {
    if (!this.subscribers.has(event)) {
      this.subscribers.set(event, []);
    }
    this.subscribers.get(event).push(callback);
  }

  _emit(event, payload) {
    const listeners = this.subscribers.get(event);
    if (listeners) {
      listeners.forEach(cb => {
        try {
          cb(payload);
        } catch (err) {
          console.error(`Erro no subscriber [${event}]:`, err);
        }
      });
    }
  }

  goTo(targetState, payload = {}) {
    if (this.currentState === targetState && targetState !== STATES.VIDEO) {
      return;
    }

    const oldState = this.currentState;
    if (targetState === STATES.VIDEO && oldState && oldState !== STATES.VIDEO) {
      this.returnStateAfterVideo = oldState;
    }

    this.previousState = oldState;
    this.currentState = targetState;

    console.log(`%c[FSM] ${oldState || 'INIT'} ➔ ${targetState}`, 'color: #d4af37; font-weight: bold;');

    if (oldState) {
      this._emit('exit', { state: oldState, nextState: targetState });
      this._deactivateDomState(oldState);
    }

    this._activateDomState(targetState);

    this._emit('enter', { state: targetState, previousState: oldState, payload });
    this._emit('transition', { from: oldState, to: targetState, payload });

    this._pushHistory(targetState, payload);
  }

  returnFromVideo() {
    this.goTo(this.returnStateAfterVideo || STATES.EXPLORER_3D);
  }

  _deactivateDomState(stateKey) {
    const el = this._getDomElementByState(stateKey);
    if (el) {
      el.classList.remove('is-active');
      el.setAttribute('aria-hidden', 'true');
    }
  }

  _activateDomState(stateKey) {
    const el = this._getDomElementByState(stateKey);
    if (el) {
      el.classList.add('is-active');
      el.removeAttribute('aria-hidden');
    }
  }

  _getDomElementByState(stateKey) {
    switch (stateKey) {
      case STATES.HERO:        return this.elements.hero;
      case STATES.EXPLORER_3D: return this.elements.explorer3d;
      case STATES.FACADE:      return this.elements.facade;
      case STATES.VIDEO:       return this.elements.video;
      default:                 return null;
    }
  }

  _pushHistory(state, payload) {
    try {
      window.history.pushState({ state, payload }, '', `#${state.toLowerCase()}`);
    } catch (e) { /* noop */ }
  }

  _bindHistory() {
    window.addEventListener('popstate', (e) => {
      if (e.state && e.state.state) {
        this.goTo(e.state.state, e.state.payload || {});
      } else if (this.currentState === STATES.VIDEO) {
        this.returnFromVideo();
      } else if (this.currentState === STATES.EXPLORER_3D || this.currentState === STATES.FACADE) {
        this.goTo(STATES.HERO);
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.currentState === STATES.VIDEO) {
        this.returnFromVideo();
      }
    });
  }

  getCurrentState() {
    return this.currentState;
  }
}
