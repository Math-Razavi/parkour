import { toPersianDigits } from '../mathematics/PythagoreanEngine.js';

export class MainMenu {
  constructor(uiRoot, { saveManager, audio, onStart, onOpenSettings }) {
    this.uiRoot = uiRoot;
    this.saveManager = saveManager;
    this.audio = audio;
    this.onStart = onStart;
    this.onOpenSettings = onOpenSettings;

    this.el = document.createElement('div');
    this.el.className = 'screen-overlay interactive';
    this.uiRoot.appendChild(this.el);
    this.view = 'home'; // home | guide | records
    this.render();
  }

  show(view = 'home') {
    this.view = view;
    this.render();
    this.el.classList.remove('hidden');
  }

  hide() {
    this.el.classList.add('hidden');
  }

  render() {
    if (this.view === 'guide') {
      this.#renderGuide();
    } else if (this.view === 'records') {
      this.#renderRecords();
    } else {
      this.#renderHome();
    }
  }

  #renderHome() {
    const high = this.saveManager.getHighScore();
    this.el.innerHTML = `
      <div class="menu-card">
        <div class="game-logo-badge">📐 ریاضی پایه هشتم • ماجراجویی سه‌بعدی</div>
        <h1 class="menu-title">پارکور فیثاغورس</h1>
        <p class="menu-subtitle">با ریاضی بپر، رکورد بزن!</p>
        <div class="menu-actions">
          <button id="menu-start-btn" class="btn btn-primary" type="button">🏃 شروع بازی</button>
          <div class="menu-actions-row">
            <button id="menu-guide-btn" class="btn btn-secondary" type="button">📖 راهنمای بازی</button>
            <button id="menu-records-btn" class="btn btn-secondary" type="button">🏆 رکوردها</button>
          </div>
          <button id="menu-settings-btn" class="btn btn-secondary" type="button">⚙️ تنظیمات</button>
        </div>
        <div class="formula-pill">
          <span>رابطه طلایی پرش:</span>
          <span class="ltr-math">a² + b² = c²</span>
        </div>
        ${
          high > 0
            ? `<p style="margin:12px 0 0;color:var(--text-muted);font-size:0.88rem;">بهترین رکورد فعلی: <strong style="color:var(--accent-gold)">${toPersianDigits(high)}</strong> امتیاز</p>`
            : ''
        }
      </div>
    `;

    this.el.querySelector('#menu-start-btn').addEventListener('click', () => {
      this.audio.play('click');
      this.audio.unlockAndStartAmbient();
      this.onStart();
    });
    this.el.querySelector('#menu-guide-btn').addEventListener('click', () => {
      this.audio.play('click');
      this.show('guide');
    });
    this.el.querySelector('#menu-records-btn').addEventListener('click', () => {
      this.audio.play('click');
      this.show('records');
    });
    this.el.querySelector('#menu-settings-btn').addEventListener('click', () => {
      this.audio.play('click');
      this.onOpenSettings();
    });
  }

  #renderGuide() {
    this.el.innerHTML = `
      <div class="menu-card">
        <div class="modal-header">
          <h2>📖 راهنمای پارکور فیثاغورس</h2>
          <button id="guide-back-btn" class="btn btn-secondary btn-icon" type="button">✕</button>
        </div>
        <div class="guide-list">
          <div class="guide-item">
            <strong>۱. حرکت کاراکتر:</strong> در کامپیوتر کلید <strong>Space</strong> و در گوشی دکمه <strong>«برای حرکت نگه دارید»</strong> را نگه دارید تا کاراکتر در مسیر بدود و به لبه دره برسد.
          </div>
          <div class="guide-item">
            <strong>۲. مثلث قائم‌الزاویه را ببین:</strong> فاصله افقی (<span class="ltr-math">a</span>) و اختلاف ارتفاع بالا یا پایین (<span class="ltr-math">b</span>) روی صفحه و در دنیای سه‌بعدی نمایش داده می‌شود.
          </div>
          <div class="guide-item">
            <strong>۳. وتر پرش را حساب کن:</strong> با رابطه <span class="ltr-math">a² + b² = c²</span> طول پرش (<span class="ltr-math">c</span>) را حساب کن. اگر جذر کامل نداشت، با دکمه <strong style="color:#fde047">√</strong> بنویس (مثلاً برای ۲ و ۳ بنویس <span class="ltr-math">√۱۳</span>).
          </div>
          <div class="guide-item">
            <strong>۴. دکمه «بپر!» را بزن:</strong> با وارد کردن پاسخ، دکمه پرش فعال می‌شود. اگر دقیق باشد روی سکو فرود می‌آیی و اگر نادرست باشد در دره سقوط می‌کنی!
          </div>
        </div>
        <button id="guide-start-btn" class="btn btn-primary" style="width:100%" type="button">متوجه شدم، بزن بریم! 🏃</button>
      </div>
    `;

    this.el.querySelector('#guide-back-btn').addEventListener('click', () => {
      this.audio.play('click');
      this.show('home');
    });
    this.el.querySelector('#guide-start-btn').addEventListener('click', () => {
      this.audio.play('click');
      this.audio.unlockAndStartAmbient();
      this.onStart();
    });
  }

  #renderRecords() {
    const stats = this.saveManager.getStats();
    const runsHtml =
      stats.recentRuns.length > 0
        ? stats.recentRuns
            .slice(0, 4)
            .map(
              (r, idx) => `
              <div class="guide-item" style="display:flex;justify-content:space-between;align-items:center;">
                <span>اجرای ${toPersianDigits(idx + 1)} • سطح ${toPersianDigits(r.level)}</span>
                <span><strong style="color:var(--accent-gold)">${toPersianDigits(r.score)}</strong> امتیاز (${toPersianDigits(r.jumps)} پرش)</span>
              </div>
            `
            )
            .join('')
        : '<div class="guide-item" style="text-align:center;color:var(--text-muted)">هنوز رکوردی ثبت نشده است. اولین بازی را شروع کن!</div>';

    this.el.innerHTML = `
      <div class="menu-card">
        <div class="modal-header">
          <h2>🏆 جدول رکوردها</h2>
          <button id="records-back-btn" class="btn btn-secondary btn-icon" type="button">✕</button>
        </div>
        <div class="stats-grid">
          <div class="stat-box"><span>بهترین رکورد</span><strong>${toPersianDigits(stats.highScore)}</strong></div>
          <div class="stat-box"><span>بیشترین پرش</span><strong>${toPersianDigits(stats.bestJumps)}</strong></div>
          <div class="stat-box"><span>بیشترین کمبو</span><strong>×${toPersianDigits(stats.bestCombo)}</strong></div>
          <div class="stat-box"><span>تعداد کل بازی‌ها</span><strong>${toPersianDigits(stats.totalGamesPlayed)}</strong></div>
        </div>
        <div class="guide-list">${runsHtml}</div>
        <button id="records-home-btn" class="btn btn-secondary" style="width:100%" type="button">بازگشت به منو</button>
      </div>
    `;

    const goHome = () => {
      this.audio.play('click');
      this.show('home');
    };
    this.el.querySelector('#records-back-btn').addEventListener('click', goHome);
    this.el.querySelector('#records-home-btn').addEventListener('click', goHome);
  }

  dispose() {
    this.el.remove();
  }
}
