// Tile Maker - pure tiling math and the A3 plan layout (no Illustrator calls).
// Units: points (1/72 in). Rectangles are Illustrator artboard rects [left, top, right, bottom],
// y up, so top > bottom.
(function () {
    'use strict';

    var PT_PER_CM = 72 / 2.54;
    var A3 = [420 / 10 * PT_PER_CM, 297 / 10 * PT_PER_CM]; // long, short side in pt

    function cm(v) { return v * PT_PER_CM; }
    function toCm(pt) { return pt / PT_PER_CM; }

    // Splits a length into n panels with overlap o, none longer than max.
    // 'equal': all panels the same size. 'full': full-size panels, the last one takes the rest.
    // Returns [{start, size}] measured from the start of the length.
    function split(len, overlap, max, mode) {
        if (!(max > 0) || len <= max) return [{ start: 0, size: len }];
        if (max <= overlap) throw new Error('Max panel size must be larger than the overlap');
        var n = Math.ceil((len - overlap) / (max - overlap));
        var out = [];
        if (mode === 'full') {
            for (var i = 0; i < n; i++) {
                var s = i * (max - overlap);
                out.push({ start: s, size: Math.min(max, len - s) });
            }
            return out;
        }
        var size = (len + (n - 1) * overlap) / n;
        for (var k = 0; k < n; k++) out.push({ start: k * (size - overlap), size: size });
        return out;
    }

    function rowLetter(i) {
        var s = '';
        i++;
        while (i > 0) {
            var m = (i - 1) % 26;
            s = String.fromCharCode(65 + m) + s;
            i = Math.floor((i - 1) / 26);
        }
        return s;
    }

    function pad2(n) { return (n < 10 ? '0' : '') + n; }

    // rect: source artboard. opts: {overlapCm, maxWCm, maxHCm (0/empty = unlimited), mode, bleedCm,
    // maxIncludesBleed, scale}. All cm values are real-world sizes; scale N means the document is drawn
    // at 1:N, so a real length L is L/N in the document. Sizes reported back (wCm, widthCm, ...) are real.
    // Each tile has its trim `rect` and its artboard `bleedRect` (trim + bleed on every side).
    // Tiles are numbered row by row, top to bottom, left to right. Row letters A, B, ...; columns 1, 2, ...
    function computeTiles(rect, opts) {
        var l = rect[0], t = rect[1], r = rect[2], b = rect[3];
        var W = r - l, H = t - b;
        if (!(W > 0 && H > 0)) throw new Error('The artboard has no size');
        var scale = opts.scale > 0 ? +opts.scale : 1;
        var doc = function (realCm) { return cm(realCm) / scale; };
        var o = doc(+opts.overlapCm || 0);
        var bleedCm = +opts.bleedCm > 0 ? +opts.bleedCm : 0, bl = doc(bleedCm);
        // A max size limits the printed panel, so it includes the bleed unless told otherwise.
        var maxOf = function (m) {
            if (!(m > 0)) return 0;
            var v = doc(m) - (opts.maxIncludesBleed === false ? 0 : 2 * bl);
            if (v <= o) throw new Error('Max panel size must be larger than the overlap' + (bl ? ' plus bleed' : ''));
            return v;
        };
        var cols = split(W, o, maxOf(opts.maxWCm), opts.mode);
        var rows = split(H, o, maxOf(opts.maxHCm), opts.mode);
        var tiles = [];
        rows.forEach(function (row, ri) {
            cols.forEach(function (col, ci) {
                var n = tiles.length + 1;
                var code = rowLetter(ri) + (ci + 1);
                tiles.push({
                    index: n, row: ri, col: ci, code: code,
                    name: 'Tile ' + pad2(n) + ' (' + code + ')',
                    rect: [l + col.start, t - row.start, l + col.start + col.size, t - row.start - row.size],
                    bleedRect: [l + col.start - bl, t - row.start + bl, l + col.start + col.size + bl, t - row.start - row.size - bl],
                    wCm: toCm(col.size) * scale, hCm: toCm(row.size) * scale
                });
            });
        });
        return {
            tiles: tiles, cols: cols.length, rows: rows.length,
            widthCm: toCm(W) * scale, heightCm: toCm(H) * scale, overlapCm: +opts.overlapCm || 0,
            bleedCm: bleedCm, scale: scale
        };
    }

    function fmtCm(v) {
        var r = Math.round(v * 10) / 10;
        return (r % 1 === 0 ? r.toFixed(0) : r.toFixed(1));
    }

    // Distinct panel sizes, e.g. "104.7 x 98 cm" or "118 x 118 cm, last 45 x 118 cm".
    function sizeSummary(res) {
        var seen = [];
        res.tiles.forEach(function (tl) {
            var s = fmtCm(tl.wCm) + ' x ' + fmtCm(tl.hCm) + ' cm';
            if (seen.indexOf(s) < 0) seen.push(s);
        });
        var out = seen.join(', ');
        if (res.bleedCm > 0) out += ' + ' + fmtCm(res.bleedCm * 10) + ' mm bleed each side';
        return out;
    }

    // The A3 plan, in plan-local coordinates: origin at the A3 artboard's top-left, x right, y DOWN.
    // Landscape when the artwork is wider than tall. Returns sizes and everything to draw.
    function planLayout(rect, res) {
        var W = rect[2] - rect[0], H = rect[1] - rect[3];
        var landscape = W >= H;
        var pw = landscape ? A3[0] : A3[1], ph = landscape ? A3[1] : A3[0];
        var margin = cm(1.5), titleH = cm(1.6), footH = cm(1.4);
        var boxW = pw - 2 * margin, boxH = ph - 2 * margin - titleH - footH;
        var k = Math.min(boxW / W, boxH / H);
        var iw = W * k, ih = H * k;
        var ix = margin + (boxW - iw) / 2, iy = margin + titleH + (boxH - ih) / 2;
        var cellMin = Infinity;
        var tiles = res.tiles.map(function (tl) {
            var x = ix + (tl.rect[0] - rect[0]) * k, y = iy + (rect[1] - tl.rect[1]) * k;
            var w = (tl.rect[2] - tl.rect[0]) * k, h = (tl.rect[1] - tl.rect[3]) * k;
            cellMin = Math.min(cellMin, w, h);
            return { x: x, y: y, w: w, h: h, label: String(tl.index), code: tl.code,
                sub: fmtCm(tl.wCm) + ' x ' + fmtCm(tl.hCm) + ' cm' };
        });
        var labelPt = Math.max(5, Math.min(36, cellMin * 0.28));
        return {
            size: [pw, ph],
            landscape: landscape,
            image: { x: ix, y: iy, w: iw, h: ih },
            tiles: tiles,
            labelPt: labelPt,
            subPt: Math.max(4, Math.min(10, labelPt * 0.38)),
            title: { x: margin, y: margin, text: 'Tiling plan', size: 16 },
            footer: {
                x: margin, y: ph - margin - footH + cm(0.5), size: 8,
                text: res.tiles.length + ' panels (' + res.cols + ' across x ' + res.rows + ' down), ' +
                    sizeSummary(res) + '. Overlap ' + fmtCm(res.overlapCm) + ' cm. Artwork ' +
                    fmtCm(res.widthCm) + ' x ' + fmtCm(res.heightCm) + ' cm' +
                    (res.scale > 1 ? ' (file drawn at 1:' + res.scale + ', print at ' + res.scale * 100 + '%)' : '') +
                    '. Panel order: rows A, B, ... top to bottom; columns 1, 2, ... left to right.'
            }
        };
    }

    // Where the A3 artboard may go (top-left corner in document coordinates), in order of
    // preference: right of the source, below, left, above. The host uses the first that fits.
    function planSpots(rect, size, gapCm) {
        var g = cm(gapCm == null ? 3 : gapCm);
        var l = rect[0], t = rect[1], r = rect[2], b = rect[3];
        return [
            [r + g, t],
            [l, b - g],
            [l - g - size[0], t],
            [l, t + g + size[1]]
        ];
    }

    // Fills a label template: {n} {total} {code} {row} {col} {size} {file} {date}.
    function formatLabel(template, tile, res, extra) {
        extra = extra || {};
        var vals = {
            n: tile.index, total: res.tiles.length, code: tile.code,
            row: rowLetter(tile.row), col: tile.col + 1,
            size: fmtCm(tile.wCm) + ' x ' + fmtCm(tile.hCm) + ' cm',
            file: extra.file || '', date: extra.date || ''
        };
        return String(template || '').replace(/\{(\w+)\}/g, function (m, k) {
            return k in vals ? String(vals[k]) : m;
        });
    }

    // Where each panel's label goes, in document coordinates: inside the panel, kept out of the
    // overlap strips (a label there would print on the neighbouring panel too) plus a margin.
    // position: 'bl' | 'br' | 'tl' | 'tr' | 'c'. Returns [{x, y, h:'left'|'right'|'center', v:'top'|'bottom'|'middle'}].
    function labelSpots(res, opts) {
        var sc = res.scale > 0 ? res.scale : 1;
        var o = cm(res.overlapCm) / sc, m = cm(opts.marginCm == null ? 1 : opts.marginCm) / sc;
        var pos = opts.position || 'bl';
        return res.tiles.map(function (t) {
            var hasL = t.col > 0, hasR = t.col < res.cols - 1, hasT = t.row > 0, hasB = t.row < res.rows - 1;
            var l = t.rect[0] + (hasL ? o : 0) + m, r = t.rect[2] - (hasR ? o : 0) - m;
            var top = t.rect[1] - (hasT ? o : 0) - m, bot = t.rect[3] + (hasB ? o : 0) + m;
            if (pos === 'c') return { x: (l + r) / 2, y: (top + bot) / 2, h: 'center', v: 'middle' };
            return {
                x: pos.charAt(1) === 'r' ? r : l,
                y: pos.charAt(0) === 't' ? top : bot,
                h: pos.charAt(1) === 'r' ? 'right' : 'left',
                v: pos.charAt(0) === 't' ? 'top' : 'bottom'
            };
        });
    }

    var api = {
        PT_PER_CM: PT_PER_CM, cm: cm, toCm: toCm, split: split, rowLetter: rowLetter,
        computeTiles: computeTiles, sizeSummary: sizeSummary, planLayout: planLayout, planSpots: planSpots,
        fmtCm: fmtCm, formatLabel: formatLabel, labelSpots: labelSpots
    };
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.Tiles = api;
})();
