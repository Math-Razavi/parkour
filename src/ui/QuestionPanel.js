import { normalizeMathInput, toPersianDigits } from '../mathematics/PythagoreanEngine.js';

export class QuestionPanel {
  constructor(uiRoot, { validator, audio, onValueChange, onJumpSubmit }) {
    this.uiRoot = uiRoot;
    this.validator = validator;
    this.audio = audio;
    this.onValueChange = onValueChange;
    this.onJumpSubmit = onJumpSubmit;

    this.el = document.createElement('div');
    this.el.className = 'question-dock hidden';
    this.uiRoot.appendChild(this.el);

    this.currentQuestion = null;
    this.rawInput = '';
    this.remainingTime = null;
    this.isPaused = false;
    this.isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

    this.#bindGlobalKeys();
  }

  #bindGlobalKeys() {
    this._onKeyDown = (e) => {
      if (this.isPaused || this.el.classList.contains('hidden')) return;

      if (document.activeElement === this.inputEl) {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.#tryJump();
        } else if (/^[rRvVsS√]$/.test(e.key)) {
          e.preventDefault();
          this.#appendToken('√');
        }
        return;
      }

      if (/^[0-9۰-۹]$/.test(e.key)) {
        e.preventDefault();
        this.#appendToken(normalizeMathInput(e.key));
      } else if (/^[rRvVsS√]$/.test(e.key)) {
        e.preventDefault();
        this.#appendToken('√');
      } else if (e.key === '.' || e.key === '٫') {
        e.preventDefault();
        this.#appendToken('.');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        this.#backspace();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        this.#tryJump();
      }
    };

    window.addEventListener('keydown', this._onKeyDown);
  }

  setInteractivePaused(paused) {
    this.isPaused = paused;
    if (this.currentQuestion) {
      this.el.classList.toggle('hidden', paused);
    }
  }

  show(question) {
    this.isPaused = false;
    this.currentQuestion = question;
    this.rawInput = '';
    this.remainingTime = question.timeLimit;
    this.#render();
    this.el.classList.remove('hidden');
    if (!this.isTouchDevice && this.inputEl) {
      setTimeout(() => this.inputEl?.focus(), 40);
    }
  }

  hide() {
    this.el.classList.add('hidden');
    this.currentQuestion = null;
    this.rawInput = '';
  }

  updateTimer(dt) {
    if (this.el.classList.contains('hidden') || this.remainingTime == null) return false;
    this.remainingTime = Math.max(0, this.remainingTime - dt);
    if (this.timerEl) {
      this.timerEl.textContent = `⏱️ ${toPersianDigits(Math.ceil(this.remainingTime))} ثانیه`;
    }
    return this.remainingTime <= 0;
  }

  #render() {
    const q = this.currentQuestion;
    const dirLabel = q.direction === 'up' ? 'صعود ↗' : 'فرود ↘';
    const inputModeAttr = this.isTouchDevice ? 'inputmode="none" readonly' : 'inputmode="text"';

    this.el.innerHTML = `
      <div class="question-card">
        <div class="question-header">
          <h3 class="question-title">چالش پرش!</h3>
          <div style="display:flex;gap:6px;align-items:center;">
            ${
              q.timeLimit != null
                ? `<span id="q-timer" class="timer-badge">⏱️ ${toPersianDigits(Math.ceil(this.remainingTime))} ثانیه</span>`
                : ''
            }
            <span class="formula-chip ltr-math">a² + b² = c²</span>
          </div>
        </div>
        <div class="triangle-data-grid">
          <div class="data-box data-box--a">
            <span class="data-box-label">طول افقی (a)</span>
            <span class="data-box-value">${toPersianDigits(q.a)} متر</span>
          </div>
          <div class="data-box data-box--b">
            <span class="data-box-label">ارتفاع عمودی (b) • ${dirLabel}</span>
            <span class="data-box-value">${toPersianDigits(q.b)} متر</span>
          </div>
        </div>
        <p class="question-prompt">${q.promptLines.question}</p>
        <div class="answer-row">
          <input
            id="q-answer-input"
            class="answer-input ltr-math"
            type="text"
            ${inputModeAttr}
            autocomplete="off"
            placeholder="مثلاً ۵ یا √۱۳"
          />
          <button id="q-jump-btn" class="btn btn-jump" type="button" disabled>
            بپر! 🏃
          </button>
        </div>
        <p class="question-helper">اگر جذر رُند نبود از دکمه <strong style="color:#fde047">√</strong> (یا کلید R) استفاده کن</p>
      </div>

      <div class="keypad-card" aria-label="صفحه‌کلید ریاضی">
        <div class="keypad-grid">
          ${[1, 2, 3, 4, 5, 6, 7, 8, 9]
            .map((d) => `<button class="key-btn" type="button" data-token="${d}">${toPersianDigits(d)}</button>`)
            .join('')}
          <button class="key-btn key-btn--radical" type="button" data-token="√" title="رادیکال">√</button>
          <button class="key-btn" type="button" data-token="0">${toPersianDigits(0)}</button>
          <button class="key-btn" type="button" data-token=".">.</button>
          <button class="key-btn key-btn--clear" style="grid-column:span 2" type="button" data-action="clear">پاک کردن</button>
          <button class="key-btn key-btn--action" type="button" data-action="back">⌫</button>
        </div>
      </div>
    `;

    this.inputEl = this.el.querySelector('#q-answer-input');
    this.jumpBtn = this.el.querySelector('#q-jump-btn');
    this.timerEl = this.el.querySelector('#q-timer');

    this.inputEl.addEventListener('input', () => {
      this.rawInput = normalizeMathInput(this.inputEl.value);
      this.#syncInputUI();
    });

    this.jumpBtn.addEventListener('click', () => {
      this.#tryJump();
    });

    this.el.querySelectorAll('.key-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.play('click');
        const token = btn.dataset.token;
        const action = btn.dataset.action;
        if (token !== undefined) {
          this.#appendToken(token);
        } else if (action === 'back') {
          this.#backspace();
        } else if (action === 'clear') {
          this.rawInput = '';
          this.#syncInputUI();
        }
      });
    });
  }

  #appendToken(token) {
    if (this.rawInput.length >= 8) return;
    if (token === '√' && this.rawInput.includes('√')) return;
    if (token === '.' && this.rawInput.split('√').pop().includes('.')) return;
    this.rawInput += token;
    this.#syncInputUI();
  }

  #backspace() {
    this.rawInput = this.rawInput.slice(0, -1);
    this.#syncInputUI();
  }

  #syncInputUI() {
    if (!this.inputEl || !this.jumpBtn) return;
    this.inputEl.value = this.rawInput ? toPersianDigits(this.rawInput) : '';

    const parsed = this.validator.parseInput(this.rawInput);
    this.jumpBtn.disabled = !parsed.valid;
    this.onValueChange?.(parsed.valid ? toPersianDigits(this.rawInput) : null);
  }

  #tryJump() {
    const parsed = this.validator.parseInput(this.rawInput);
    if (!parsed.valid) return;
    this.audio.play('click');
    this.onJumpSubmit(this.rawInput);
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    this.el.remove();
  }
}
