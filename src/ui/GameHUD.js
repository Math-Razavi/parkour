import { toPersianDigits } from '../mathematics/PythagoreanEngine.js';

export class GameHUD {
  constructor(uiRoot, { audio, onPause, onResume, onRestart, onOpenSettings, onQuitToMenu, onToggleSound }) {
    this.uiRoot = uiRoot;
    this.audio = audio;
    this.callbacks = { onPause, onResume, onRestart, onOpenSettings, onQuitToMenu, onToggleSound };

    this.hudEl = document.createElement('div');
    this.hudEl.className = 'hud-top hidden';

    this.feedbackEl = document.createElement('div');
    this.feedbackEl.className = 'feedback-banner hidden';
    this.feedbackTimer = null;

    this.pauseEl = document.createElement('div');
    this.pauseEl.className = 'screen-overlay interactive hidden';

    this.moveDockEl = document.createElement('div');
    this.moveDockEl.className = 'move-dock hidden';
    this.isMovingHeld = false;

    this.uiRoot.append(this.hudEl, this.feedbackEl, this.moveDockEl, this.pauseEl);
    this.#renderPauseModal();
    this.#renderMoveDock();
  }

  #renderMoveDock() {
    this.moveDockEl.innerHTML = `
      <button id="move-hold-btn" class="btn btn-move" type="button">
        🏃 برای حرکت نگه دارید
      </button>
      <div class="move-hint">در کامپیوتر: کلید <strong>Space</strong> را نگه دارید</div>
    `;

    const btn = this.moveDockEl.querySelector('#move-hold-btn');
    const setHeld = (held) => {
      this.isMovingHeld = held;
      btn.classList.toggle('active', held);
    };

    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.setPointerCapture?.(e.pointerId);
      setHeld(true);
    });
    btn.addEventListener('pointerup', () => setHeld(false));
    btn.addEventListener('pointercancel', () => setHeld(false));
    btn.addEventListener('lostpointercapture', () => setHeld(false));
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  showMoveControl(visible) {
    if (!visible) {
      this.isMovingHeld = false;
      this.moveDockEl.querySelector('#move-hold-btn')?.classList.remove('active');
    }
    this.moveDockEl.classList.toggle('hidden', !visible);
  }

  show() {
    this.hudEl.classList.remove('hidden');
  }

  hide() {
    this.hudEl.classList.add('hidden');
    this.showMoveControl(false);
    this.hideFeedback();
    this.hidePause();
  }

  update({ score, highScore, hearts, maxHearts, level, jumps, combo, soundEnabled }) {
    let heartsHtml = '';
    for (let i = 0; i < maxHearts; i++) {
      const lost = i >= hearts;
      heartsHtml += `<span class="heart-icon ${lost ? 'lost' : ''}" aria-label="${lost ? 'قلب از دست رفته' : 'قلب سالم'}">❤️</span>`;
    }

    this.hudEl.innerHTML = `
      <div class="hud-cluster">
        <div class="hud-pill">
          <div class="hearts-row">${heartsHtml}</div>
        </div>
        <div class="hud-pill">
          <span>امتیاز:</span>
          <strong>${toPersianDigits(score)}</strong>
        </div>
        <div class="hud-pill">
          <span>رکورد:</span>
          <strong>${toPersianDigits(highScore)}</strong>
        </div>
        <div class="hud-pill">
          <span>سطح ${toPersianDigits(level)}</span>
          <span>•</span>
          <span>پرش: ${toPersianDigits(jumps)}</span>
        </div>
        ${
          combo >= 2
            ? `<div class="hud-pill combo-badge">🔥 کمبو ×${toPersianDigits(combo)}</div>`
            : ''
        }
      </div>
      <div class="hud-cluster">
        <button id="hud-sound-btn" class="btn btn-secondary btn-icon" type="button" title="صدا">${soundEnabled ? '🔊' : '🔇'}</button>
        <button id="hud-pause-btn" class="btn btn-secondary btn-icon" type="button" title="توقف">⏸️</button>
      </div>
    `;

    this.hudEl.querySelector('#hud-pause-btn').addEventListener('click', () => {
      this.audio.play('click');
      this.callbacks.onPause();
    });
    this.hudEl.querySelector('#hud-sound-btn').addEventListener('click', () => {
      this.callbacks.onToggleSound();
    });
  }

  showFeedback({ type, title, detail, duration = 3400 }) {
    if (this.feedbackTimer) {
      clearTimeout(this.feedbackTimer);
    }
    this.feedbackEl.className = `feedback-banner ${type === 'success' ? 'feedback-banner--success' : 'feedback-banner--error'}`;
    this.feedbackEl.innerHTML = `
      <h4>${title}</h4>
      ${detail ? `<p>${detail}</p>` : ''}
    `;
    this.feedbackEl.classList.remove('hidden');

    this.feedbackTimer = setTimeout(() => {
      this.hideFeedback();
    }, duration);
  }

  hideFeedback() {
    if (this.feedbackTimer) {
      clearTimeout(this.feedbackTimer);
      this.feedbackTimer = null;
    }
    this.feedbackEl.classList.add('hidden');
  }

  #renderPauseModal() {
    this.pauseEl.innerHTML = `
      <div class="menu-card" style="width:min(380px,92vw)">
        <h2 class="menu-title" style="font-size:1.6rem">توقف بازی</h2>
        <p class="menu-subtitle">کمی استراحت کن و دوباره ادامه بده!</p>
        <div class="menu-actions">
          <button id="pause-resume-btn" class="btn btn-primary" type="button">▶️ ادامه بازی</button>
          <button id="pause-restart-btn" class="btn btn-secondary" type="button">🔄 شروع مجدد</button>
          <button id="pause-settings-btn" class="btn btn-secondary" type="button">⚙️ تنظیمات</button>
          <button id="pause-menu-btn" class="btn btn-danger" type="button">🏠 بازگشت به منو</button>
        </div>
      </div>
    `;

    this.pauseEl.querySelector('#pause-resume-btn').addEventListener('click', () => {
      this.audio.play('click');
      this.callbacks.onResume();
    });
    this.pauseEl.querySelector('#pause-restart-btn').addEventListener('click', () => {
      this.audio.play('click');
      this.callbacks.onRestart();
    });
    this.pauseEl.querySelector('#pause-settings-btn').addEventListener('click', () => {
      this.audio.play('click');
      this.callbacks.onOpenSettings();
    });
    this.pauseEl.querySelector('#pause-menu-btn').addEventListener('click', () => {
      this.audio.play('click');
      this.callbacks.onQuitToMenu();
    });
  }

  showPause() {
    this.pauseEl.classList.remove('hidden');
  }

  hidePause() {
    this.pauseEl.classList.add('hidden');
  }

  dispose() {
    this.hideFeedback();
    this.hudEl.remove();
    this.feedbackEl.remove();
    this.moveDockEl.remove();
    this.pauseEl.remove();
  }
}
