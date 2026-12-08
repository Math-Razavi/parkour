import { toPersianDigits } from '../mathematics/PythagoreanEngine.js';

export class GameOver {
  constructor(uiRoot, { audio, onRetry, onMenu }) {
    this.uiRoot = uiRoot;
    this.audio = audio;
    this.onRetry = onRetry;
    this.onMenu = onMenu;

    this.el = document.createElement('div');
    this.el.className = 'screen-overlay interactive hidden';
    this.uiRoot.appendChild(this.el);
  }

  show({ score, highScore, jumps, maxCombo, isNewRecord }) {
    this.el.innerHTML = `
      <div class="menu-card">
        <div class="game-logo-badge">${isNewRecord ? '🏆 رکورد جدید ثبت شد!' : '🎯 پایان مسیر'}</div>
        <h2 class="menu-title">بازی تمام شد!</h2>
        <p class="menu-subtitle">هر اشتباه فرصتی برای یادگیری بهتر قضیه فیثاغورس است!</p>
        <div class="stats-grid">
          <div class="stat-box"><span>امتیاز شما</span><strong>${toPersianDigits(score)}</strong></div>
          <div class="stat-box"><span>بهترین رکورد</span><strong>${toPersianDigits(highScore)}</strong></div>
          <div class="stat-box"><span>پرش‌های موفق</span><strong>${toPersianDigits(jumps)}</strong></div>
          <div class="stat-box"><span>بیشترین کمبو</span><strong>×${toPersianDigits(maxCombo)}</strong></div>
        </div>
        <div class="menu-actions">
          <button id="gameover-retry-btn" class="btn btn-primary" type="button">🔄 تلاش دوباره</button>
          <button id="gameover-menu-btn" class="btn btn-secondary" type="button">🏠 بازگشت به منو</button>
        </div>
      </div>
    `;

    this.el.querySelector('#gameover-retry-btn').addEventListener('click', () => {
      this.audio.play('click');
      this.onRetry();
    });
    this.el.querySelector('#gameover-menu-btn').addEventListener('click', () => {
      this.audio.play('click');
      this.onMenu();
    });

    this.el.classList.remove('hidden');
  }

  hide() {
    this.el.classList.add('hidden');
  }

  dispose() {
    this.el.remove();
  }
}
