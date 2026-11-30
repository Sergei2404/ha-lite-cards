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
