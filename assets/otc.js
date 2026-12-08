/* The Orange Hour: shared helpers for every page. */
(function () {
  var OTC = window.OTC = window.OTC || {};
  OTC.site = 'https://theorangehour.notionmktg.ae';

  /** Calls the Apps Script backend. Retries with backoff when Google is busy or the network drops. */
  OTC.api = function (action, data, opts) {
    opts = opts || {};
    var retries = opts.retries == null ? 4 : opts.retries;
    var body = JSON.stringify(Object.assign({ action: action }, data || {}));
    var attempt = 0;
    if (window.OTC_MOCK) return new Promise(function (res) { setTimeout(function () { res(window.OTC_MOCK(action, data || {})); }, 650); });
    function once() {
      var ctrl = window.AbortController ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, opts.timeout || 25000);
      return fetch(window.OTC_API, {
        method: 'POST', body: body, redirect: 'follow', cache: 'no-store',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: ctrl ? ctrl.signal : undefined
      }).then(function (r) {
        clearTimeout(timer);
        if (!r.ok) throw new Error('http_' + r.status);
        return r.json();
      }).then(function (j) {
        if (j && j.error === 'busy') throw new Error('busy');
        /* This reply means the request arrived without its content (a network turned it into a plain page load). Try again. */
        if (!j || typeof j !== 'object' || j.service) throw new Error('bad_reply');
        return j;
      }).catch(function (e) {
        clearTimeout(timer);
        if (attempt >= retries) throw e;
        attempt++;
        if (opts.onRetry) opts.onRetry(attempt, e);
        var wait = Math.min(8000, 700 * Math.pow(2, attempt - 1)) + Math.random() * 500;
        return new Promise(function (res) { setTimeout(res, wait); }).then(once);
      });
    }
    return once();
  };

  OTC.$ = function (s, root) { return (root || document).querySelector(s); };
  OTC.$$ = function (s, root) { return Array.prototype.slice.call((root || document).querySelectorAll(s)); };
  OTC.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  /** Draws a QR code as crisp SVG markup. */
  OTC.qrSvg = function (text, opts) {
    opts = opts || {};
    var qr = qrcode(0, 'M');
    qr.addData(text, /^[0-9A-Z $%*+\-./:]+$/.test(text) ? 'Alphanumeric' : 'Byte');
    qr.make();
    var n = qr.getModuleCount(), q = opts.quiet == null ? 4 : opts.quiet, size = n + q * 2, d = '';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (qr.isDark(y, x)) d += 'M' + (x + q) + ' ' + (y + q) + 'h1v1h-1z';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + ' ' + size + '" shape-rendering="crispEdges" role="img" aria-label="' + OTC.esc(opts.label || 'QR code') + '">' +
      '<rect width="' + size + '" height="' + size + '" fill="#fff"/><path d="' + d + '" fill="#1A120D"/></svg>';
  };

  OTC.time = function (ms) {
    if (!ms) return '';
    try { return new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dubai' }); }
    catch (e) { var d = new Date(ms); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  };

  OTC.store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { } }
  };

  /** Calendar file for Friday 11 December, 16:00 to 23:30 Dubai (12:00 to 19:30 UTC). */
  OTC.ics = function () {
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//notion//The Orange Hour//EN', 'BEGIN:VEVENT',
      'UID:the-orange-hour-2026@notionmktg.ae', 'DTSTAMP:20261204T000000Z', 'DTSTART:20261211T120000Z', 'DTEND:20261211T193000Z',
      'SUMMARY:The Orange Hour, talabat and Instashop year end party', 'LOCATION:Nikki Beach Club & Restaurant\\, Dubai', 'URL:https://maps.app.goo.gl/jbYpMDPREYqNTrvD8?g_st=iw',
      'DESCRIPTION:Bring the QR pass from your email. Doors open at 16:00. Beach casual\\, come as you are. Map: https://maps.app.goo.gl/jbYpMDPREYqNTrvD8?g_st=iw', 'END:VEVENT', 'END:VCALENDAR'];
    var blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'The-Orange-Hour.ics';
    document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 500);
  };
})();
