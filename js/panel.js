// Tile Maker - panel controller (CEP). All geometry comes from Tiles (js/tiles.js); the host
// script (jsx/host.jsx) only creates artboards and draws.
(function () {
    'use strict';

    var FIELDS = ['scale', 'overlapCm', 'maxWCm', 'maxHCm', 'bleedMm', 'maxIncludesBleed', 'bleedInArtboard', 'cropMarks',
        'mode', 'plan', 'replace',
        'labels', 'labelText', 'customText', 'labelPos', 'labelSize', 'labelColor', 'labelBox'];
    var STORE_KEY = 'tileMaker.settings';
    var PREVIEW_PX = 2400; // longest side of the artwork picture on the plan
    var info = null;       // active artboard from tmInfo()
    var lastSig = '';
    var busy = false;

    function $(id) { return document.getElementById(id); }

    function status(msg, kind) {
        $('status').textContent = msg || '';
        $('status').className = kind || '';
    }

    function settings() {
        var s = {};
        FIELDS.forEach(function (f) {
            var el = $(f);
            if (el.type === 'checkbox') s[f] = el.checked;
            else if (el.type === 'number') s[f] = el.value === '' ? 0 : parseFloat(el.value) || 0;
            else s[f] = el.value;
        });
        return s;
    }

    function save() {
        try { localStorage.setItem(STORE_KEY, JSON.stringify(settings())); } catch (e) { /* ignore */ }
    }

    function load() {
        var s;
        try { s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { s = null; }
        if (!s) return;
        FIELDS.forEach(function (f) {
            if (!(f in s)) return;
            var el = $(f);
            if (el.type === 'checkbox') el.checked = !!s[f];
            else el.value = s[f] === 0 && f === 'maxHCm' ? '' : s[f];
        });
    }

    function evalHost(script) {
        return new Promise(function (resolve) { window.__adobe_cep__.evalScript(script, resolve); });
    }

    // ---------- labels ----------

    function labelSpecs(res, s) {
        if (!s.labels) return [];
        var extra = { file: info.doc, date: new Date().toLocaleDateString('sv-SE') };
        var spots = Tiles.labelSpots(res, { position: s.labelPos, marginCm: 1 });
        return res.tiles.map(function (t, i) {
            var lines = [Tiles.formatLabel(s.labelText, t, res, extra)];
            if (s.customText) lines.push(Tiles.formatLabel(s.customText, t, res, extra));
            var text = lines.filter(function (x) { return x; }).join('\r'); // \r = new line in Illustrator
            var sp = spots[i];
            return { text: text, x: sp.x, y: sp.y, h: sp.h, v: sp.v };
        }).filter(function (l) { return l.text; });
    }

    // ---------- source + preview ----------

    // Settings as computeTiles options (bleed in cm, scale as a number).
    function tileOpts(s) {
        return {
            overlapCm: s.overlapCm, maxWCm: s.maxWCm, maxHCm: s.maxHCm, mode: s.mode,
            bleedCm: s.bleedMm / 10, maxIncludesBleed: s.maxIncludesBleed, scale: +s.scale || 1
        };
    }

    function compute() {
        if (!info || !info.ok) return null;
        return Tiles.computeTiles(info.rect, tileOpts(settings()));
    }

    function refresh() {
        var src = $('source');
        if (!info || !info.ok) {
            src.className = 'warn';
            src.textContent = info && info.error ? info.error : 'No document open';
            drawPreview(null);
            $('summary').textContent = '';
            return;
        }
        var st = settings(), sc = +st.scale || 1;
        var w = Tiles.toCm(info.rect[2] - info.rect[0]), h = Tiles.toCm(info.rect[1] - info.rect[3]);
        var size = Tiles.fmtCm(w) + ' x ' + Tiles.fmtCm(h) + ' cm';
        if (sc > 1) size += ' in the file = ' + Tiles.fmtCm(w * sc) + ' x ' + Tiles.fmtCm(h * sc) + ' cm real (1:' + sc + ')';
        var bleedNote = st.bleedMm > 0
            ? '. Artwork should run ' + Tiles.fmtCm(st.bleedMm / sc) + ' mm past the artboard edges (bleed' + (sc > 1 ? ' at 1:' + sc : '') + ').'
            : '';
        src.className = info.isTile ? 'warn' : '';
        src.textContent = info.isTile
            ? '"' + info.name + '" is a tile or the plan. Click the original artboard first.'
            : info.name + ': ' + size + (info.tiles ? ' (' + info.tiles + ' tile artboards in this document)' : '') + bleedNote;
        try {
            var res = compute();
            drawPreview(res);
            $('summary').textContent = res.tiles.length + ' panel' + (res.tiles.length === 1 ? '' : 's') +
                ' (' + res.cols + ' across x ' + res.rows + ' down): ' + Tiles.sizeSummary(res);
        } catch (e) {
            drawPreview(null);
            $('summary').textContent = e.message;
        }
    }

    function drawPreview(res) {
        var cv = $('preview');
        var rect = cv.getBoundingClientRect();
        var W = rect.width, H = rect.height, pad = 10;
        var dpr = window.devicePixelRatio || 1;
        cv.width = Math.round(W * dpr);
        cv.height = Math.round(H * dpr);
        var g = cv.getContext('2d');
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, W, H);
        if (!res || !info || !info.ok) return;
        var r = info.rect, aw = r[2] - r[0], ah = r[1] - r[3];
        var k = Math.min((W - 2 * pad) / aw, (H - 2 * pad) / ah);
        var ox = (W - aw * k) / 2, oy = (H - ah * k) / 2;
        g.fillStyle = '#fff';
        g.fillRect(ox, oy, aw * k, ah * k);
        var colours = ['230,57,70', '29,120,200', '42,157,92', '240,160,30', '130,80,190', '20,160,170'];
        res.tiles.forEach(function (t, i) {
            var c = colours[i % colours.length];
            var x = ox + (t.rect[0] - r[0]) * k, y = oy + (r[1] - t.rect[1]) * k;
            var w = (t.rect[2] - t.rect[0]) * k, h = (t.rect[1] - t.rect[3]) * k;
            g.fillStyle = 'rgba(' + c + ',0.18)';
            g.fillRect(x, y, w, h);
            g.strokeStyle = 'rgb(' + c + ')';
            g.lineWidth = 1;
            g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
            var fs = Math.max(8, Math.min(16, Math.min(w, h) * 0.3));
            g.fillStyle = '#222';
            g.font = '600 ' + fs + 'px -apple-system, sans-serif';
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.fillText(String(t.index), x + w / 2, y + h / 2);
        });
        // Label positions: a small mark where each label is anchored.
        var s = settings();
        if (s.labels) {
            g.fillStyle = '#e0306b';
            Tiles.labelSpots(res, { position: s.labelPos, marginCm: 1 }).forEach(function (sp) {
                var px = ox + (sp.x - r[0]) * k, py = oy + (r[1] - sp.y) * k;
                var mw = 14, mh = 4;
                var lx = sp.h === 'right' ? px - mw : sp.h === 'center' ? px - mw / 2 : px;
                var ly = sp.v === 'bottom' ? py - mh : sp.v === 'middle' ? py - mh / 2 : py;
                g.fillRect(lx, ly, mw, mh);
            });
        }
    }

    // Follow the active artboard (cheap call; geometry changes redraw the preview).
    function poll() {
        if (busy || document.hidden) return;
        evalHost('tmInfo()').then(function (txt) {
            var next;
            try { next = JSON.parse(txt); } catch (e) { next = { ok: false, error: 'Illustrator is busy' }; }
            var sig = JSON.stringify(next);
            if (sig === lastSig) return;
            lastSig = sig;
            info = next;
            refresh();
        });
    }

    // ---------- actions ----------

    function guard(fn) {
        return function () {
            save();
            busy = true;
            var buttons = document.querySelectorAll('button');
            buttons.forEach(function (b) { b.disabled = true; });
            Promise.resolve().then(fn).catch(function (e) {
                status(e.message || String(e), 'err');
            }).then(function () {
                busy = false;
                lastSig = '';
                buttons.forEach(function (b) { b.disabled = false; });
                poll();
            });
        };
    }

    $('btnMake').addEventListener('click', guard(function () {
        if (!info || !info.ok) throw new Error('Open a document first.');
        if (info.isTile) throw new Error('Click the original artboard (not a tile or the plan) first.');
        var s = settings();
        var res = compute();
        var plan = s.plan ? Tiles.planLayout(info.rect, res) : null;
        var longest = Math.max(info.rect[2] - info.rect[0], info.rect[1] - info.rect[3]);
        var spec = {
            srcIndex: info.index,
            srcRect: info.rect,
            // Artboards are the trimmed panel; bleed comes with the PDF export (or inside the artboard if asked).
            tiles: res.tiles.map(function (t) { return { name: t.name, rect: s.bleedInArtboard ? t.bleedRect : t.rect }; }),
            plan: plan,
            spots: plan ? Tiles.planSpots(info.rect, plan.size, 3) : [],
            exportScale: Math.max(1, Math.min(776, PREVIEW_PX / longest * 100)),
            labels: labelSpecs(res, s),
            labelStyle: {
                size: (s.labelSize > 0 ? s.labelSize : 24) / (+s.scale || 1), // printed size at 1:N
                color: String(s.labelColor).split(',').map(Number),
                box: s.labelBox
            }
        };
        status('Making ' + res.tiles.length + ' tiles...');
        var before = s.replace && info.tiles ? evalHost('tmRemove()') : Promise.resolve('');
        return before.then(function () {
            return evalHost('tmMake(' + JSON.stringify(spec) + ')');
        }).then(function (out) {
            if (!out || out === 'EvalScript error.') throw new Error('Illustrator script failed.');
            if (out.indexOf('ERR:') === 0) throw new Error(out.slice(4));
            var p = out.slice(3).split('|');
            var msg = p[0] + ' tile artboards made' + (spec.labels.length ? ', with labels.' : '.');
            if (s.plan) {
                msg += p[1] === '1'
                    ? ' A3 tiling plan added' + (p[2] === '1' ? '.' : ', but the artwork picture could not be made.')
                    : ' No room on the canvas for the A3 plan.';
            }
            status(msg + ' Export with File > Export > Export As (Use Artboards) to get one file per panel.', 'ok');
        });
    }));

    $('btnPdf').addEventListener('click', guard(function () {
        var s = settings();
        if (s.bleedInArtboard && s.bleedMm > 0) {
            throw new Error('The bleed is already inside the artboards. Untick "Add bleed to the artboard size" and make the tiles again, or bleed would be added twice.');
        }
        var bleedPt = Tiles.cm(s.bleedMm / 10) / (+s.scale || 1);
        status('Exporting PDFs (choose a folder)...');
        return evalHost('tmExportPdf(' + bleedPt + ',' + (s.cropMarks ? 'true' : 'false') + ')').then(function (out) {
            if (out === 'CANCEL') { status(''); return; }
            if (!out || out === 'EvalScript error.') throw new Error('Illustrator script failed.');
            if (out.indexOf('ERR:') === 0) throw new Error(out.slice(4));
            var p = out.slice(3).split('|');
            status(p[0] + ' panel PDFs saved with ' + Tiles.fmtCm(s.bleedMm) + ' mm bleed' +
                (s.cropMarks ? ' and crop marks' : '') + ' in ' + p[1], 'ok');
        });
    }));

    $('btnSetup').addEventListener('click', function () { evalHost('tmDocumentSetup()'); });

    $('btnRemove').addEventListener('click', guard(function () {
        return evalHost('tmRemove()').then(function (out) {
            if (!out || out.indexOf('OK:') !== 0) throw new Error(out ? out.replace(/^ERR:/, '') : 'Illustrator script failed.');
            status(out.slice(3) + ' tile/plan artboards removed.', 'ok');
        });
    }));

    FIELDS.forEach(function (f) {
        var el = $(f);
        el.addEventListener('change', function () { save(); refresh(); });
        if (el.type === 'number') el.addEventListener('input', refresh);
    });
    window.addEventListener('resize', refresh);
    function syncLabelOpts() { $('lblOpts').classList.toggle('off', !$('labels').checked); }
    $('labels').addEventListener('change', syncLabelOpts);

    load();
    syncLabelOpts();
    poll();
    setInterval(poll, 1500);
})();
