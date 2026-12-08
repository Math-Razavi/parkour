export const GAME_STATES = Object.freeze({
  MENU: 'MENU',
  RUNNING: 'RUNNING',
  APPROACHING_GAP: 'APPROACHING_GAP',
  QUESTION: 'QUESTION',
  JUMPING: 'JUMPING',
  LANDING: 'LANDING',
  HURT: 'HURT',
  GAME_OVER: 'GAME_OVER',
  PAUSED: 'PAUSED',
});

const VALID_TRANSITIONS = Object.freeze({
  [GAME_STATES.MENU]: new Set([GAME_STATES.RUNNING]),
  [GAME_STATES.RUNNING]: new Set([
    GAME_STATES.APPROACHING_GAP,
    GAME_STATES.QUESTION,
    GAME_STATES.PAUSED,
    GAME_STATES.GAME_OVER,
    GAME_STATES.MENU,
  ]),
  [GAME_STATES.APPROACHING_GAP]: new Set([
    GAME_STATES.QUESTION,
    GAME_STATES.PAUSED,
    GAME_STATES.MENU,
  ]),
  [GAME_STATES.QUESTION]: new Set([
    GAME_STATES.JUMPING,
    GAME_STATES.HURT,
    GAME_STATES.PAUSED,
    GAME_STATES.GAME_OVER,
    GAME_STATES.MENU,
  ]),
  [GAME_STATES.JUMPING]: new Set([
    GAME_STATES.LANDING,
    GAME_STATES.HURT,
    GAME_STATES.PAUSED,
    GAME_STATES.MENU,
  ]),
  [GAME_STATES.LANDING]: new Set([
    GAME_STATES.RUNNING,
    GAME_STATES.PAUSED,
    GAME_STATES.MENU,
  ]),
  [GAME_STATES.HURT]: new Set([
    GAME_STATES.QUESTION,
    GAME_STATES.GAME_OVER,
    GAME_STATES.MENU,
  ]),
  [GAME_STATES.GAME_OVER]: new Set([GAME_STATES.RUNNING, GAME_STATES.MENU]),
  [GAME_STATES.PAUSED]: new Set([
    GAME_STATES.RUNNING,
    GAME_STATES.APPROACHING_GAP,
    GAME_STATES.QUESTION,
    GAME_STATES.JUMPING,
    GAME_STATES.LANDING,
    GAME_STATES.MENU,
  ]),
});

export class GameStateMachine {
  constructor(initialState = GAME_STATES.MENU) {
    this.current = initialState;
    this.previousBeforePause = null;
    this.listeners = new Set();
  }

  get state() {
    return this.current;
  }

  onChange(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  canTransition(nextState) {
    if (this.current === nextState) return false;
    const allowed = VALID_TRANSITIONS[this.current];
    return Boolean(allowed && allowed.has(nextState));
  }

  transition(nextState, payload = null) {
    if (!this.canTransition(nextState)) {
      console.warn(`Blocked invalid state transition: ${this.current} -> ${nextState}`);
      return false;
    }

    const prev = this.current;
    if (nextState === GAME_STATES.PAUSED) {
      this.previousBeforePause = prev;
    }
    this.current = nextState;

    for (const listener of this.listeners) {
      listener(nextState, prev, payload);
    }
    return true;
  }

  resumeFromPause() {
    if (this.current !== GAME_STATES.PAUSED) return false;
    const target = this.previousBeforePause || GAME_STATES.RUNNING;
    this.previousBeforePause = null;
    return this.transition(target);
  }
}
