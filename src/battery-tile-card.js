/*
 * Battery Tile Card — квадратна плитка в стилі HomeKit: великий заряд батареї і чи вона заряджається.
 * Як і svitlo-lite-card: лише ES2015 + Custom Elements v1, без ?., ??, .at(), полів класу і бібліотек,
 * щоб працювало в старих WebView (Android 5 / Fully Kiosk).
 *
 * type: custom:battery-tile-card
 * entity: sensor.battery_soc            # заряд, %
 * power_entity: sensor.battery_power    # необов'язково: Вт, плюс = заряд, мінус = розряд
 * name: Батарея                               # необов'язково
 * invert_power: false                         # необов'язково: якщо в сенсора плюс = розряд
 * idle_watts: 15                              # необов'язково: менше за модулем — «не заряджається»
 * low_level: 20                               # необов'язково: нижче — червона батарейка
 */
(function () {
  var IOS = { green: '#34c759', orange: '#ff9f0a', red: '#ff453a' };

  function num(st) {
    if (!st) return null;
    var v = parseFloat(st.state);
    return isNaN(v) ? null : v;
  }

  function powerText(w) {
    var a = Math.abs(w);
    return a >= 1000 ? (a / 1000).toFixed(2).replace('.', ',') + ' кВт' : Math.round(a) + ' Вт';
  }

  // iOS-подібна батарейка: контур, заповнення за рівнем, «носик», блискавка під час заряду
  function batterySvg(level, fill, frame, bolt) {
    var w = Math.max(0, Math.min(100, level || 0)) / 100 * 37;
    if (w > 0 && w < 3) w = 3;
    return '<svg viewBox="0 0 50 24" width="100%" height="100%" preserveAspectRatio="xMinYMid meet">' +
      '<rect x="1.5" y="1.5" width="42" height="21" rx="6" fill="none" stroke="' + frame + '" stroke-width="2"/>' +
      '<path d="M46 8.5 a2.5 2.5 0 0 1 0 7 z" fill="' + frame + '"/>' +
      (w ? '<rect x="4" y="4" width="' + w + '" height="16" rx="3.5" fill="' + fill + '"/>' : '') +
      (bolt ? '<path class="bolt" d="M25 2.5 L15.5 13.6 H21.6 L19.8 21.5 L29.2 10.4 H23.1 Z" fill="#fff" ' +
        'stroke="rgba(0,0,0,0.35)" stroke-width="1" stroke-linejoin="round"/>' : '') +
      '</svg>';
  }

  var STYLE =
    ':host{display:block;height:100%}' +
    'ha-card{position:relative;box-sizing:border-box;height:100%;overflow:hidden;cursor:pointer;' +
      'border:none;border-radius:calc(var(--u,150px) * 0.15);background:rgba(44,44,46,0.92);color:#fff;' +
      '-webkit-tap-highlight-color:transparent;transition:background-color .4s ease,color .4s ease;' +
      'font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","Helvetica Neue",Roboto,sans-serif}' +
    'ha-card.on{background:rgba(255,255,255,0.95);color:#1c1c1e}' +
    '.in{position:absolute;top:0;right:0;bottom:0;left:0;box-sizing:border-box;padding:calc(var(--u,150px) * 0.095);' +
      'display:flex;flex-direction:column;justify-content:space-between}' +
    '.top{display:flex;align-items:center;justify-content:space-between}' +
    '.batt{width:calc(var(--u,150px) * 0.27);height:calc(var(--u,150px) * 0.13)}' +
    '.name{font-size:calc(var(--u,150px) * 0.085);font-weight:600;opacity:.55;white-space:nowrap;overflow:hidden;' +
      'text-overflow:ellipsis;margin-left:calc(var(--u,150px) * 0.05)}' +
    '.value{display:flex;align-items:flex-start;line-height:.86;letter-spacing:-0.035em;margin-top:auto}' +
    '.num{font-size:calc(var(--u,150px) * 0.47);font-weight:700}' +
    '.three .num{font-size:calc(var(--u,150px) * 0.38)}' +
    '.pct{font-size:calc(var(--u,150px) * 0.17);font-weight:600;opacity:.5;margin:calc(var(--u,150px) * 0.035) 0 0 calc(var(--u,150px) * 0.012)}' +
    '.status{margin-top:calc(var(--u,150px) * 0.045);line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.t{font-size:calc(var(--u,150px) * 0.085);font-weight:600}' +
    '.d{font-size:calc(var(--u,150px) * 0.078);opacity:.55}' +
    '.dot{display:inline-block;width:calc(var(--u,150px) * 0.05);height:calc(var(--u,150px) * 0.05);border-radius:50%;' +
      'margin-right:calc(var(--u,150px) * 0.03);vertical-align:middle;position:relative;top:-1px}' +
    '.bolt{animation:pulse 1.8s ease-in-out infinite}' +
    '@keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}';

  function BatteryTileCard() {
    return Reflect.construct(HTMLElement, [], BatteryTileCard);
  }
  BatteryTileCard.prototype = Object.create(HTMLElement.prototype);
  BatteryTileCard.prototype.constructor = BatteryTileCard;
  Object.setPrototypeOf(BatteryTileCard, HTMLElement);

  BatteryTileCard.prototype.setConfig = function (config) {
    if (!config || !config.entity) throw new Error('Вкажіть entity: сенсор заряду батареї, %');
    this._config = config;
    this._sig = null;
    if (this._hass) this._render();
  };

  Object.defineProperty(BatteryTileCard.prototype, 'hass', {
    set: function (hass) {
      this._hass = hass;
      var c = this._config || {};
      var sig = [c.entity, c.power_entity].map(function (id) {
        var s = id && hass.states[id];
        return s ? s.state : '';
      }).join('#');
      if (sig !== this._sig) { this._sig = sig; this._render(); }
    },
    get: function () { return this._hass; }
  });

  BatteryTileCard.prototype.connectedCallback = function () {
    var self = this;
    if (window.ResizeObserver && !this._ro) {
      this._ro = new ResizeObserver(function () { self._layout(); });
      this._ro.observe(this);
    } else if (!window.ResizeObserver && !this._onResize) {
      this._onResize = function () { self._layout(); };
      window.addEventListener('resize', this._onResize);
    }
    if (this._hass) this._render();
    // запасні перевимірювання, поки сітка дашборда розкладається
    [60, 400, 1500].forEach(function (ms) { setTimeout(function () { self._layout(); }, ms); });
  };

  BatteryTileCard.prototype.disconnectedCallback = function () {
    if (this._ro) { this._ro.disconnect(); this._ro = null; }
    if (this._onResize) { window.removeEventListener('resize', this._onResize); this._onResize = null; }
  };

  BatteryTileCard.prototype.getCardSize = function () { return 3; };
  BatteryTileCard.prototype.getGridOptions = function () {
    return { columns: 6, rows: 2, min_columns: 3, min_rows: 2 };
  };

  // Розмір шрифтів — від меншої сторони плитки. У сітці секцій висоту задає HA;
  // у звичайному (masonry) дашборді висоти немає, тоді плитка стає квадратною за шириною.
  BatteryTileCard.prototype._layout = function () {
    var card = this.shadowRoot && this.shadowRoot.querySelector('ha-card');
    if (!card) return;
    card.style.height = '';
    var w = this.clientWidth;
    var h = this.clientHeight;
    if (!w) return;
    if (h < 20) { h = w; card.style.height = w + 'px'; }
    card.style.setProperty('--u', Math.min(w, h) + 'px');
  };

  BatteryTileCard.prototype._render = function () {
    if (!this._config || !this._hass) return;
    if (!this.shadowRoot) {
      var self = this;
      this.attachShadow({ mode: 'open' });
      this.shadowRoot.addEventListener('click', function () {
        var ev = new CustomEvent('hass-more-info', { detail: { entityId: self._config.entity }, bubbles: true, composed: true });
        self.dispatchEvent(ev);
      });
    }
    var c = this._config;
    var hass = this._hass;
    var level = num(hass.states[c.entity]);
    var power = c.power_entity ? num(hass.states[c.power_entity]) : null;
    if (power !== null && c.invert_power) power = -power;
    var idle = c.idle_watts !== undefined ? Number(c.idle_watts) : 15;
    var low = c.low_level !== undefined ? Number(c.low_level) : 20;

    var mode = 'idle';
    if (power !== null && power > idle) mode = 'charge';
    else if (power !== null && power < -idle) mode = 'discharge';

    var isLow = level !== null && level < low;
    var on = mode === 'charge';
    var title, detail = '', dot = '';
    if (level === null) {
      title = 'Немає даних';
    } else if (mode === 'charge') {
      title = 'Заряджається';
      detail = powerText(power);
    } else if (mode === 'discharge') {
      title = 'Розряджається';
      detail = powerText(power);
      dot = isLow ? IOS.red : IOS.orange;
    } else if (power === null) {
      title = 'Заряд батареї';
    } else {
      title = level >= 99 ? 'Заряджено' : 'Не заряджається';
    }

    var frame = on ? 'rgba(28,28,30,0.45)' : 'rgba(255,255,255,0.5)';
    var fill = on ? IOS.green : (isLow ? IOS.red : '#ffffff');
    var shown = level === null ? '—' : String(Math.round(level));

    this.shadowRoot.innerHTML =
      '<style>' + STYLE + '</style>' +
      '<ha-card class="' + (on ? 'on' : '') + '"><div class="in">' +
        '<div class="top"><div class="batt">' + batterySvg(level, fill, frame, on) + '</div>' +
          '<div class="name">' + (c.name || 'Батарея') + '</div></div>' +
        '<div class="value' + (shown.length >= 3 ? ' three' : '') + '"><span class="num">' + shown + '</span>' +
          (level === null ? '' : '<span class="pct">%</span>') + '</div>' +
        '<div class="status"><div class="t">' + (dot ? '<span class="dot" style="background:' + dot + '"></span>' : '') +
          title + '</div>' + (detail ? '<div class="d">' + detail + '</div>' : '') + '</div>' +
      '</div></ha-card>';
    this._layout();
  };

  if (!customElements.get('battery-tile-card')) {
    customElements.define('battery-tile-card', BatteryTileCard);
    window.customCards = window.customCards || [];
    window.customCards.push({ type: 'battery-tile-card', name: 'Battery Tile Card', description: 'Квадратна плитка заряду батареї в стилі HomeKit' });
  }
})();
