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
