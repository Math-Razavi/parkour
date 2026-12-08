export class SettingsModal {
  constructor(uiRoot, { saveManager, audio, onSettingsChanged, onClose }) {
    this.uiRoot = uiRoot;
    this.saveManager = saveManager;
    this.audio = audio;
    this.onSettingsChanged = onSettingsChanged;
    this.onClose = onClose;

    this.el = document.createElement('div');
    this.el.className = 'screen-overlay interactive hidden';
    this.el.style.zIndex = '30';
    this.uiRoot.appendChild(this.el);
  }

  show() {
    this.render();
    this.el.classList.remove('hidden');
  }

  hide() {
    this.el.classList.add('hidden');
  }

  render() {
    const s = this.saveManager.getSettings();
    const qualities = [
      { id: 'AUTO', label: 'خودکار' },
      { id: 'LOW', label: 'پایین' },
      { id: 'MEDIUM', label: 'متوسط' },
      { id: 'HIGH', label: 'بالا' },
    ];

    this.el.innerHTML = `
      <div class="menu-card" style="width:min(440px,94vw)">
        <div class="modal-header">
          <h2>⚙️ تنظیمات بازی</h2>
          <button id="settings-close-btn" class="btn btn-secondary btn-icon" type="button">✕</button>
        </div>

        <div class="setting-row">
          <span>کیفیت گرافیک</span>
          <div class="segmented" id="quality-seg">
            ${qualities
              .map(
                (q) =>
                  `<button type="button" data-q="${q.id}" class="${s.quality === q.id ? 'active' : ''}">${q.label}</button>`
              )
              .join('')}
          </div>
        </div>

        <div class="setting-row">
          <span>افکت‌های صوتی</span>
          <button id="toggle-sfx-btn" class="btn btn-secondary" type="button">
            ${s.soundEnabled ? '🔊 روشن' : '🔇 خاموش'}
          </button>
        </div>

        <div class="setting-row">
          <span>صدای محیطی (طبیعت و آبشار)</span>
          <button id="toggle-ambient-btn" class="btn btn-secondary" type="button">
            ${s.musicEnabled ? '🌊 روشن' : '🔇 خاموش'}
          </button>
        </div>

        <div class="setting-row">
          <span>میزان صدا</span>
          <input id="volume-slider" type="range" min="0" max="1" step="0.05" value="${s.volume ?? 0.75}" style="width:140px;" />
        </div>

        <button id="settings-done-btn" class="btn btn-primary" style="width:100%;margin-top:8px;" type="button">تأیید و بازگشت</button>
      </div>
    `;

    this.el.querySelectorAll('#quality-seg button').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.play('click');
        const updated = this.saveManager.updateSettings({ quality: btn.dataset.q });
        this.onSettingsChanged(updated);
        this.render();
      });
    });

    this.el.querySelector('#toggle-sfx-btn').addEventListener('click', () => {
      const updated = this.saveManager.updateSettings({ soundEnabled: !s.soundEnabled });
      this.onSettingsChanged(updated);
      this.audio.play('click');
      this.render();
    });

    this.el.querySelector('#toggle-ambient-btn').addEventListener('click', () => {
      this.audio.play('click');
      const updated = this.saveManager.updateSettings({ musicEnabled: !s.musicEnabled });
      this.onSettingsChanged(updated);
      this.render();
    });

    this.el.querySelector('#volume-slider').addEventListener('input', (e) => {
      const updated = this.saveManager.updateSettings({ volume: Number(e.target.value) });
      this.onSettingsChanged(updated);
    });

    const close = () => {
      this.audio.play('click');
      this.hide();
      this.onClose?.();
    };
    this.el.querySelector('#settings-close-btn').addEventListener('click', close);
    this.el.querySelector('#settings-done-btn').addEventListener('click', close);
  }

  dispose() {
    this.el.remove();
  }
}
