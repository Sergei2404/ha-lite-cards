/*! ha-lite-cards v1.0.0 — https://github.com/Sergei2404/ha-lite-cards */
console.info('%c HA-LITE-CARDS %c v1.0.0 ', 'color:#fff;background:#34c759;font-weight:700', 'color:#34c759;background:#1c1c1e');

/*
 * Svitlo Lite Card — графік відключень зі svitlo_live для старих WebView (Android 5 / Fully Kiosk).
 * Свідомо без ?., ??, .at(), полів класу і бібліотек: лише ES2015 + Custom Elements v1.
 *
 * type: custom:svitlo-lite-card
 * entity: sensor.svitlo_kyiv_1_1_electricity    # сенсор svitlo_live з атрибутами today_48half / tomorrow_48half
 * title: Світло                                           # необов'язково
 * status_entity: binary_sensor.grid_present               # необов'язково: фактична наявність світла (on/off)
 * since_entity: input_datetime.grid_last_change           # необов'язково: коли востаннє змінився стан
 * show_tomorrow: true                                     # необов'язково, за замовчуванням true
 */
(function () {
  var COLORS = { on: '#3b6e34', off: '#8a1c14', unknown: '#555555' };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function slotTime(i) { return pad(Math.floor(i / 2) % 24) + ':' + (i % 2 ? '30' : '00'); }

  // Поточна година/хвилина в часовому поясі HA (з запасним варіантом — час пристрою)
  function nowParts(tz) {
    var d = new Date();
    if (tz) {
      try {
        var s = d.toLocaleTimeString('en-GB', { timeZone: tz, hour12: false, hour: '2-digit', minute: '2-digit' });
        var m = s.match(/(\d{1,2}):(\d{2})/);
        if (m) return { h: parseInt(m[1], 10) % 24, m: parseInt(m[2], 10) };
      } catch (e) { /* старий WebView без timeZone */ }
    }
    return { h: d.getHours(), m: d.getMinutes() };
  }

  function timeOf(date, tz) {
    if (tz) {
      try {
        var s = date.toLocaleTimeString('en-GB', { timeZone: tz, hour12: false, hour: '2-digit', minute: '2-digit' });
        var m = s.match(/(\d{1,2}):(\d{2})/);
        if (m) return pad(parseInt(m[1], 10) % 24) + ':' + m[2];
      } catch (e) { /* fallback нижче */ }
    }
    return pad(date.getHours()) + ':' + pad(date.getMinutes());
  }

  function parseSince(state) {
    if (!state || state === 'unknown' || state === 'unavailable') return null;
    // input_datetime: "2026-11-29 16:39:00" (локальний час); ISO з поясом теж підходить
    var d = new Date(String(state).replace(' ', 'T'));
    return isNaN(d.getTime()) ? null : d;
  }

  function slots(list) {
    if (!list || !list.length) return null;
    var known = false;
    for (var i = 0; i < list.length; i++) if (list[i] === 'on' || list[i] === 'off') known = true;
    return known ? list : null;
  }

  // 48 слотів -> відрізки однакового стану
  function runs(list) {
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var s = list[i] === 'on' || list[i] === 'off' ? list[i] : 'unknown';
      if (out.length && out[out.length - 1].state === s) out[out.length - 1].end = i + 1;
      else out.push({ state: s, start: i, end: i + 1 });
    }
    return out;
  }

  function hoursText(h) {
    if (h === null || h === undefined || h === '') return '—';
    var v = Number(h);
    if (isNaN(v)) return String(h);
    return (v % 1 ? v.toFixed(1).replace('.', ',') : String(v)) + ' год';
  }

  function durationText(ms) {
    var min = Math.max(0, Math.floor(ms / 60000));
    return pad(Math.floor(min / 60)) + ' год ' + pad(min % 60) + ' хв';
  }

  function barHtml(list, markerPct) {
    var rs = runs(list);
    var html = '<div class="bar">';
    for (var i = 0; i < rs.length; i++) {
      var r = rs[i];
      html += '<div class="seg" style="left:' + (r.start / 48 * 100) + '%;width:' + ((r.end - r.start) / 48 * 100) +
        '%;background:' + COLORS[r.state] + '"></div>';
    }
    for (var h = 1; h < 24; h++) html += '<div class="tick" style="left:' + (h / 24 * 100) + '%"></div>';
    if (markerPct !== null) html += '<div class="now" style="left:' + markerPct + '%"></div>';
    html += '</div>';

    // Підписи: початок доби і кожна зміна стану; близькі підписи переносяться в другий рядок
    var labels = [{ pct: 0, text: '00:00' }];
    for (var j = 1; j < rs.length; j++) labels.push({ pct: rs[j].start / 48 * 100, text: slotTime(rs[j].start) });
    var lastPct = [-100, -100];
    var rowsUsed = 1;
    html += '<div class="labels">';
    for (var k = 0; k < labels.length; k++) {
      var l = labels[k];
      var row = l.pct - lastPct[0] >= 9 ? 0 : (l.pct - lastPct[1] >= 9 ? 1 : 0);
      lastPct[row] = l.pct;
      if (row === 1) rowsUsed = 2;
      var align = l.pct < 4 ? 'translateX(0)' : (l.pct > 94 ? 'translateX(-100%)' : 'translateX(-50%)');
      html += '<span style="left:' + l.pct + '%;top:' + (row * 1.2) + 'em;transform:' + align + '">' + l.text + '</span>';
    }
    html += '</div>';
    return html.replace('<div class="labels">', '<div class="labels" style="height:' + (rowsUsed * 1.2) + 'em">');
  }

  function SvitloLiteCard() {
    return Reflect.construct(HTMLElement, [], SvitloLiteCard);
  }
  SvitloLiteCard.prototype = Object.create(HTMLElement.prototype);
  SvitloLiteCard.prototype.constructor = SvitloLiteCard;
  Object.setPrototypeOf(SvitloLiteCard, HTMLElement);

  SvitloLiteCard.prototype.setConfig = function (config) {
    if (!config || !config.entity) throw new Error('Вкажіть entity: sensor.svitlo_..._electricity');
    this._config = config;
    this._sig = null;
    if (this._hass) this._render();
  };

  Object.defineProperty(SvitloLiteCard.prototype, 'hass', {
    set: function (hass) {
      this._hass = hass;
      var c = this._config || {};
      var sig = [c.entity, c.status_entity, c.since_entity].map(function (id) {
        var s = id && hass.states[id];
        return s ? s.state + '|' + s.last_updated : '';
      }).join('#');
      if (sig !== this._sig) { this._sig = sig; this._render(); }
    },
    get: function () { return this._hass; }
  });

  SvitloLiteCard.prototype.connectedCallback = function () {
    var self = this;
    if (!this._timer) this._timer = setInterval(function () { self._render(); }, 60000);
    if (this._hass) this._render();
  };

  SvitloLiteCard.prototype.disconnectedCallback = function () {
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
  };

  SvitloLiteCard.prototype.getCardSize = function () { return 5; };

  SvitloLiteCard.prototype._render = function () {
    if (!this._config || !this._hass) return;
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    var c = this._config;
    var hass = this._hass;
    var tz = hass.config && hass.config.time_zone;
    var st = hass.states[c.entity];
    var title = c.title || 'Світло';

    if (!st) {
      this.shadowRoot.innerHTML = '<ha-card><div style="padding:16px">Сутність не знайдена: ' + c.entity + '</div></ha-card>';
      return;
    }
    var a = st.attributes || {};
    var today = slots(a.today_48half);
    var tomorrow = c.show_tomorrow === false ? null : slots(a.tomorrow_48half);
    var now = nowParts(tz);
    var idx = now.h * 2 + (now.m >= 30 ? 1 : 0);
    var markerPct = (now.h * 60 + now.m) / 1440 * 100;

    // Фактичний стан: status_entity, інакше — за графіком
    var isOn = null;
    var statusSt = c.status_entity ? hass.states[c.status_entity] : null;
    if (statusSt && (statusSt.state === 'on' || statusSt.state === 'off')) isOn = statusSt.state === 'on';
    else if (today) isOn = today[idx] === 'on' ? true : (today[idx] === 'off' ? false : null);

    var since = null;
    if (c.since_entity && hass.states[c.since_entity]) since = parseSince(hass.states[c.since_entity].state);
    if (!since && statusSt && statusSt.last_changed) since = new Date(statusSt.last_changed);

    var pill = isOn === null ? '<div class="pill unk">НЕВІДОМО</div>' :
      (isOn ? '<div class="pill on">Є СВІТЛО</div>' : '<div class="pill off">НЕМАЄ СВІТЛА</div>');

    var sub = '';
    if (since && isOn !== null) {
      sub = '<div class="sub">' + (isOn ? 'Світло є з ' : 'Світла немає з ') + timeOf(since, tz) +
        ' · ' + durationText(Date.now() - since.getTime()) + '</div>';
    }

    // Найближча зміна за графіком (сьогодні + завтра)
    var nextLabel = 'Наступна зміна';
    var nextValue = '—';
    if (today) {
      var all = today.concat(tomorrow || []);
      var cur = today[idx];
      for (var j = idx + 1; j < all.length; j++) {
        if (all[j] !== cur && (all[j] === 'on' || all[j] === 'off')) {
          nextLabel = all[j] === 'off' ? 'Вимкнуть о' : 'Увімкнуть о';
          nextValue = (j >= 48 ? 'завтра ' : '') + slotTime(j % 48);
          break;
        }
      }
    }

    var body = '';
    if (today) {
      // Підпис «Сьогодні» потрібен лише тоді, коли нижче є ще й «Завтра»
      body += (tomorrow ? '<div class="day">Сьогодні</div>' : '') + barHtml(today, markerPct);
    } else {
      body += '<div class="empty">Графіка на сьогодні немає</div>';
    }
    if (tomorrow) {
      body += '<div class="day">Завтра <span class="muted">· без світла ' + hoursText(a.tomorrow_outage_hours) + '</span></div>' +
        barHtml(tomorrow, null);
    }

    this.shadowRoot.innerHTML =
      '<style>' +
      ':host{display:block}' +
      'ha-card{padding:12px 14px;color:var(--primary-text-color)}' +
      '.head{display:flex;align-items:center;justify-content:space-between}' +
      '.title{display:flex;align-items:center;font-size:20px;font-weight:700}' +
      '.title ha-icon{color:#f7c948;margin-right:8px;--mdc-icon-size:26px}' +
      '.pill{padding:5px 12px;border-radius:10px;font-weight:700;font-size:13px;color:#fff;white-space:nowrap}' +
      '.pill.on{background:' + COLORS.on + '}.pill.off{background:' + COLORS.off + '}.pill.unk{background:' + COLORS.unknown + '}' +
      '.sub{color:var(--secondary-text-color);font-size:13px;margin-top:4px;line-height:1.3}' +
      '.day{font-size:12px;font-weight:600;margin:8px 0 4px}' +
      '.muted{font-weight:400;color:var(--secondary-text-color)}' +
      '.bar{position:relative;height:34px;margin-top:10px;border-radius:8px;overflow:hidden;background:' + COLORS.unknown + '}' +
      '.day+.bar{margin-top:0}' +
      '.seg{position:absolute;top:0;bottom:0}' +
      '.tick{position:absolute;top:0;bottom:0;width:1px;background:rgba(255,255,255,0.12)}' +
      '.now{position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:#fff;box-shadow:0 0 5px #fff}' +
      '.labels{position:relative;margin-top:3px;font-size:12px;line-height:1.2;color:var(--secondary-text-color)}' +
      '.labels span{position:absolute;white-space:nowrap}' +
      '.stats{display:flex;margin-top:8px}' +
      '.box{flex:1;border:1px solid var(--divider-color,rgba(255,255,255,0.12));border-radius:10px;padding:5px 8px;text-align:center}' +
      '.box+.box{margin-left:8px}' +
      '.box .k{font-size:12px;color:var(--secondary-text-color)}' +
      '.box .v{font-size:18px;font-weight:700;margin-top:1px}' +
      '.empty{margin-top:10px;color:var(--secondary-text-color)}' +
      '</style>' +
      '<ha-card>' +
      '<div class="head"><div class="title"><ha-icon icon="mdi:lightbulb-on-outline"></ha-icon>' + title + '</div>' + pill + '</div>' +
      sub + body +
      '<div class="stats">' +
      '<div class="box"><div class="k">' + nextLabel + '</div><div class="v">' + nextValue + '</div></div>' +
      '<div class="box"><div class="k">Без світла сьогодні</div><div class="v">' + hoursText(a.today_outage_hours) + '</div></div>' +
      '</div>' +
      '</ha-card>';
  };

  if (!customElements.get('svitlo-lite-card')) {
    customElements.define('svitlo-lite-card', SvitloLiteCard);
    window.customCards = window.customCards || [];
    window.customCards.push({ type: 'svitlo-lite-card', name: 'Svitlo Lite Card', description: 'Графік відключень для старих планшетів' });
  }
})();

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

/*
 * Outage Tile Card — плитка графіка відключень у стилі HomeKit (пара до battery-tile-card).
 * Велика цифра — час найближчої зміни, під нею поточний стан, унизу шкала доби.
 * Лише ES2015 + Custom Elements v1, без ?., ??, .at(), полів класу і бібліотек — для старих WebView.
 *
 * type: custom:outage-tile-card
 * entity: sensor.svitlo_kyiv_1_1_electricity   # сенсор svitlo_live з today_48half / tomorrow_48half
 * name: Світло                                           # необов'язково
 * status_entity: binary_sensor.grid_present              # необов'язково: фактична наявність світла (on/off)
 * since_entity: input_datetime.grid_last_change          # необов'язково: коли востаннє змінився стан
 * show_tomorrow: false                                   # необов'язково: друга шкала на завтра (для вищої плитки)
 */
(function () {
  var IOS = { green: '#34c759', red: '#ff453a', yellow: '#ffcc00', grey: 'rgba(142,142,147,0.45)' };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function slotTime(i) { return pad(Math.floor(i / 2) % 24) + ':' + (i % 2 ? '30' : '00'); }

  // Поточна година/хвилина в часовому поясі HA (запасний варіант — час пристрою)
  function nowParts(tz) {
    var d = new Date();
    if (tz) {
      try {
        var s = d.toLocaleTimeString('en-GB', { timeZone: tz, hour12: false, hour: '2-digit', minute: '2-digit' });
        var m = s.match(/(\d{1,2}):(\d{2})/);
        if (m) return { h: parseInt(m[1], 10) % 24, m: parseInt(m[2], 10) };
      } catch (e) { /* старий WebView без timeZone */ }
    }
    return { h: d.getHours(), m: d.getMinutes() };
  }

  function parseSince(state) {
    if (!state || state === 'unknown' || state === 'unavailable') return null;
    var d = new Date(String(state).replace(' ', 'T'));
    return isNaN(d.getTime()) ? null : d;
  }

  function slots(list) {
    if (!list || !list.length) return null;
    for (var i = 0; i < list.length; i++) if (list[i] === 'on' || list[i] === 'off') return list;
    return null;
  }

  function runs(list) {
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var s = list[i] === 'on' || list[i] === 'off' ? list[i] : 'unknown';
      if (out.length && out[out.length - 1].state === s) out[out.length - 1].end = i + 1;
      else out.push({ state: s, start: i, end: i + 1 });
    }
    return out;
  }

  function shortDur(min) {
    min = Math.max(0, Math.round(min));
    var h = Math.floor(min / 60);
    return h ? h + ':' + pad(min % 60) : (min % 60) + ' хв';
  }

  function bulbSvg(on) {
    return '<svg viewBox="0 0 24 24" width="100%" height="100%">' +
      '<path d="M12 2.2a6.8 6.8 0 0 0-3.9 12.4c.6.4.9 1 .9 1.7V17h6v-.7c0-.7.3-1.3.9-1.7A6.8 6.8 0 0 0 12 2.2z" ' +
        (on ? 'fill="' + IOS.yellow + '"' : 'fill="none" stroke="currentColor" stroke-width="1.6" opacity="0.6"') + '/>' +
      '<path d="M9 18.6h6M9.8 21h4.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity="' + (on ? '0.55' : '0.6') + '"/>' +
      (on ? '' : '<path d="M4 3.5 20 20.5" stroke="' + IOS.red + '" stroke-width="1.9" stroke-linecap="round"/>') +
      '</svg>';
  }

  function barHtml(list, markerPct) {
    var rs = runs(list);
    var html = '<div class="bar">';
    for (var i = 0; i < rs.length; i++) {
      var r = rs[i];
      var color = r.state === 'on' ? IOS.green : (r.state === 'off' ? IOS.red : IOS.grey);
      html += '<i style="left:' + (r.start / 48 * 100) + '%;width:' + ((r.end - r.start) / 48 * 100) + '%;background:' + color + '"></i>';
    }
    if (markerPct !== null) html += '<b style="left:' + markerPct + '%"></b>';
    return html + '</div>';
  }

  var STYLE =
    ':host{display:block;height:100%}' +
    'ha-card{position:relative;box-sizing:border-box;height:100%;overflow:hidden;cursor:pointer;' +
      'border:none;border-radius:calc(var(--u,150px) * 0.15);background:rgba(44,44,46,0.92);color:#fff;' +
      '-webkit-tap-highlight-color:transparent;transition:background-color .4s ease,color .4s ease;' +
      'font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","Helvetica Neue",Roboto,sans-serif}' +
    'ha-card.on{background:rgba(255,255,255,0.95);color:#1c1c1e}' +
    '.in{position:absolute;top:0;right:0;bottom:0;left:0;box-sizing:border-box;padding:calc(var(--u,150px) * 0.095);' +
      'display:flex;flex-direction:column}' +
    '.top{display:flex;align-items:center;justify-content:space-between}' +
    '.ico{width:calc(var(--u,150px) * 0.16);height:calc(var(--u,150px) * 0.16)}' +
    '.name{font-size:calc(var(--u,150px) * 0.085);font-weight:600;opacity:.55;white-space:nowrap;overflow:hidden;' +
      'text-overflow:ellipsis;margin-left:calc(var(--u,150px) * 0.05)}' +
    '.main{flex:1;display:flex;flex-direction:column;justify-content:flex-end;min-height:0}' +
    '.lbl{font-size:calc(var(--u,150px) * 0.072);opacity:.6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.big{font-size:var(--big,calc(var(--u,150px) * 0.3));font-weight:700;line-height:.95;letter-spacing:-0.03em;' +
      'font-variant-numeric:tabular-nums}' +
    '.big.dash{opacity:.5}' +
    '.st{font-size:calc(var(--u,150px) * 0.08);font-weight:600;margin-top:calc(var(--u,150px) * 0.02);' +
      'white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.dot{display:inline-block;width:calc(var(--u,150px) * 0.05);height:calc(var(--u,150px) * 0.05);border-radius:50%;' +
      'margin-right:calc(var(--u,150px) * 0.03);vertical-align:middle;position:relative;top:-1px}' +
    '.bars{margin-top:calc(var(--u,150px) * 0.055)}' +
    '.bar{position:relative;height:calc(var(--u,150px) * 0.065);border-radius:calc(var(--u,150px) * 0.035);' +
      'overflow:hidden;background:' + IOS.grey + '}' +
    '.bar i{position:absolute;top:0;bottom:0}' +
    '.bar b{position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,0.35)}' +
    'ha-card.on .bar b{background:#1c1c1e;box-shadow:0 0 0 1px rgba(255,255,255,0.8)}' +
    '.hours{position:relative;height:calc(var(--u,150px) * 0.075);font-size:calc(var(--u,150px) * 0.056);opacity:.45}' +
    '.hours span{position:absolute;top:calc(var(--u,150px) * 0.012)}' +
    '.compact .hours{display:none}' +
    '.tm{font-size:calc(var(--u,150px) * 0.056);opacity:.5;margin:calc(var(--u,150px) * 0.03) 0 calc(var(--u,150px) * 0.012)}';

  function OutageTileCard() {
    return Reflect.construct(HTMLElement, [], OutageTileCard);
  }
  OutageTileCard.prototype = Object.create(HTMLElement.prototype);
  OutageTileCard.prototype.constructor = OutageTileCard;
  Object.setPrototypeOf(OutageTileCard, HTMLElement);

  OutageTileCard.prototype.setConfig = function (config) {
    if (!config || !config.entity) throw new Error('Вкажіть entity: sensor.svitlo_..._electricity');
    this._config = config;
    this._sig = null;
    if (this._hass) this._render();
  };

  Object.defineProperty(OutageTileCard.prototype, 'hass', {
    set: function (hass) {
      this._hass = hass;
      var c = this._config || {};
      var sig = [c.entity, c.status_entity, c.since_entity].map(function (id) {
        var s = id && hass.states[id];
        return s ? s.state + '|' + s.last_updated : '';
      }).join('#');
      if (sig !== this._sig) { this._sig = sig; this._render(); }
    },
    get: function () { return this._hass; }
  });

  OutageTileCard.prototype.connectedCallback = function () {
    var self = this;
    if (!this._timer) this._timer = setInterval(function () { self._render(); }, 60000);
    if (window.ResizeObserver && !this._ro) {
      this._ro = new ResizeObserver(function () { self._layout(); });
      this._ro.observe(this);
    } else if (!window.ResizeObserver && !this._onResize) {
      this._onResize = function () { self._layout(); };
      window.addEventListener('resize', this._onResize);
    }
    if (this._hass) this._render();
    [60, 400, 1500].forEach(function (ms) { setTimeout(function () { self._layout(); }, ms); });
  };

  OutageTileCard.prototype.disconnectedCallback = function () {
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
    if (this._ro) { this._ro.disconnect(); this._ro = null; }
    if (this._onResize) { window.removeEventListener('resize', this._onResize); this._onResize = null; }
  };

  OutageTileCard.prototype.getCardSize = function () { return 3; };
  OutageTileCard.prototype.getGridOptions = function () {
    return { columns: 6, rows: 2, min_columns: 4, min_rows: 2 };
  };

  // Як у battery-tile-card: розмір — від меншої сторони; без висоти від сітки плитка квадратна
  OutageTileCard.prototype._layout = function () {
    var card = this.shadowRoot && this.shadowRoot.querySelector('ha-card');
    if (!card) return;
    card.style.height = '';
    var w = this.clientWidth;
    var h = this.clientHeight;
    if (!w) return;
    if (h < 20) { h = w; card.style.height = w + 'px'; }
    var u = Math.min(w, h);
    card.style.setProperty('--u', u + 'px');
    // «22:30» займає ≈2,75 em: цифра обмежена і висотою, і шириною плитки
    card.style.setProperty('--big', Math.min(u * 0.33, (w - u * 0.19) / 2.75) + 'px');
    // підписи годин під шкалою — лише на плитках, вищих за квадрат
    var inner = card.firstChild;
    if (inner) inner.className = 'in' + (h < u * 1.1 ? ' compact' : '');
  };

  OutageTileCard.prototype._render = function () {
    if (!this._config || !this._hass) return;
    if (!this.shadowRoot) {
      var self = this;
      this.attachShadow({ mode: 'open' });
      this.shadowRoot.addEventListener('click', function () {
        var id = self._config.status_entity || self._config.entity;
        self.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: id }, bubbles: true, composed: true }));
      });
    }
    var c = this._config;
    var hass = this._hass;
    var tz = hass.config && hass.config.time_zone;
    var st = hass.states[c.entity];
    var a = (st && st.attributes) || {};
    var today = slots(a.today_48half);
    var tomorrow = slots(a.tomorrow_48half);
    var now = nowParts(tz);
    var nowMin = now.h * 60 + now.m;
    var idx = now.h * 2 + (now.m >= 30 ? 1 : 0);

    // Фактичний стан: status_entity, інакше — за графіком
    var isOn = null;
    var statusSt = c.status_entity ? hass.states[c.status_entity] : null;
    if (statusSt && (statusSt.state === 'on' || statusSt.state === 'off')) isOn = statusSt.state === 'on';
    else if (today) isOn = today[idx] === 'on' ? true : (today[idx] === 'off' ? false : null);

    // Найближча зміна за графіком відносно фактичного стану
    var lbl = 'Графіка немає';
    var big = '—';
    if (today && isOn !== null) {
      var all = today.concat(tomorrow || []);
      var target = isOn ? 'off' : 'on';
      var j = -1;
      if (isOn || today[idx] === 'off') {
        for (var k = idx + 1; k < all.length; k++) if (all[k] === target) { j = k; break; }
      }
      if (j >= 0) {
        var mins = j * 30 - nowMin;
        // для зміни аж завтра відлік не потрібен, а з ним підпис не влазить у плитку 2×2
        lbl = (isOn ? 'Вимкнуть ' : 'Увімкнуть ') + (j >= 48 ? 'завтра о' : 'о · за ' + shortDur(mins));
        big = slotTime(j % 48);
      } else {
        lbl = isOn ? 'Відключень не заплановано' : 'Позапланове відключення';
      }
    }

    var since = null;
    if (c.since_entity && hass.states[c.since_entity]) since = parseSince(hass.states[c.since_entity].state);
    if (!since && statusSt && statusSt.last_changed) since = new Date(statusSt.last_changed);
    var stText = isOn === null ? 'Невідомо' : (isOn ? 'Є світло' : 'Немає світла');
    if (since && isOn !== null) stText += ' · ' + shortDur((Date.now() - since.getTime()) / 60000);

    var bars = '';
    if (today) {
      bars += barHtml(today, nowMin / 1440 * 100) +
        '<div class="hours"><span style="left:0">00</span><span style="left:25%;transform:translateX(-50%)">06</span>' +
        '<span style="left:50%;transform:translateX(-50%)">12</span><span style="left:75%;transform:translateX(-50%)">18</span>' +
        '<span style="right:0">24</span></div>';
      if (c.show_tomorrow && tomorrow) bars += '<div class="tm">Завтра</div>' + barHtml(tomorrow, null);
    }

    this.shadowRoot.innerHTML =
      '<style>' + STYLE + '</style>' +
      '<ha-card class="' + (isOn ? 'on' : '') + '"><div class="in">' +
        '<div class="top"><div class="ico">' + bulbSvg(isOn === true) + '</div><div class="name">' + (c.name || 'Світло') + '</div></div>' +
        '<div class="main">' +
          '<div class="lbl">' + lbl + '</div>' +
          '<div class="big' + (big === '—' ? ' dash' : '') + '">' + big + '</div>' +
          '<div class="st">' + (isOn === false ? '<span class="dot" style="background:' + IOS.red + '"></span>' : '') + stText + '</div>' +
        '</div>' +
        (bars ? '<div class="bars">' + bars + '</div>' : '') +
      '</div></ha-card>';
    this._layout();
  };

  if (!customElements.get('outage-tile-card')) {
    customElements.define('outage-tile-card', OutageTileCard);
    window.customCards = window.customCards || [];
    window.customCards.push({ type: 'outage-tile-card', name: 'Outage Tile Card', description: 'Плитка графіка відключень у стилі HomeKit' });
  }
})();
