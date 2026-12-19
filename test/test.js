// Run: node test/test.js
'use strict';
const assert = require('assert');
const path = require('path');
const T = require(path.join(__dirname, '..', 'js', 'tiles.js'));

let failures = 0;
function test(name, fn) {
    try { fn(); console.log('ok   ' + name); }
    catch (e) { failures++; console.log('FAIL ' + name + '\n     ' + e.message); }
}
const cm = T.cm;
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
// Artboard rect for a W x H cm artwork, top-left at (0, 0), y up.
const board = (w, h) => [0, 0, cm(w), -cm(h)];

test('fits in one panel: no split', () => {
    const r = T.computeTiles(board(100, 80), { overlapCm: 2, maxWCm: 118, maxHCm: 118 });
    assert.strictEqual(r.tiles.length, 1);
    assert.deepStrictEqual(r.tiles[0].rect, board(100, 80));
});

test('300 x 200 cm, overlap 2, max 118: 3 x 2 equal panels within 118 cm', () => {
    const r = T.computeTiles(board(300, 200), { overlapCm: 2, maxWCm: 118, maxHCm: 118 });
    assert.strictEqual(r.cols, 3);
    assert.strictEqual(r.rows, 2);
    r.tiles.forEach(t => {
        assert.ok(t.wCm <= 118 + 1e-9 && t.hCm <= 118 + 1e-9, t.name + ' ' + t.wCm + 'x' + t.hCm);
    });
    // equal: (300 + 2*2)/3 = 101.33 wide, (200 + 2)/2 = 101 tall
    assert.ok(near(r.tiles[0].wCm, 304 / 3));
    assert.ok(near(r.tiles[0].hCm, 101));
});

test('neighbours overlap by exactly 2 cm and the tiles cover the artwork edge to edge', () => {
    const rect = board(300, 200);
    const r = T.computeTiles(rect, { overlapCm: 2, maxWCm: 118, maxHCm: 118 });
    const a = r.tiles[0], b = r.tiles[1], below = r.tiles[r.cols];
    assert.ok(near(T.toCm(a.rect[2] - b.rect[0]), 2), 'horizontal overlap');
    assert.ok(near(T.toCm(below.rect[1] - a.rect[3]), 2), 'vertical overlap');
    const last = r.tiles[r.tiles.length - 1];
    assert.ok(near(r.tiles[0].rect[0], rect[0]) && near(r.tiles[0].rect[1], rect[1]));
    assert.ok(near(last.rect[2], rect[2]) && near(last.rect[3], rect[3]));
});

test('exactly 118 cm wide stays one column; 118.1 splits', () => {
    assert.strictEqual(T.computeTiles(board(118, 50), { overlapCm: 2, maxWCm: 118 }).cols, 1);
    assert.strictEqual(T.computeTiles(board(118.1, 50), { overlapCm: 2, maxWCm: 118 }).cols, 2);
});

test('234 cm = 2 full panels of 118 with 2 cm overlap', () => {
    const r = T.computeTiles(board(234, 50), { overlapCm: 2, maxWCm: 118 });
    assert.strictEqual(r.cols, 2);
    assert.ok(near(r.tiles[0].wCm, 118));
});

test('full mode: full panels, last one takes the rest', () => {
    const r = T.computeTiles(board(250, 50), { overlapCm: 2, maxWCm: 118, mode: 'full' });
    assert.strictEqual(r.cols, 3);
    assert.ok(near(r.tiles[0].wCm, 118) && near(r.tiles[1].wCm, 118));
    assert.ok(near(r.tiles[2].wCm, 250 - 2 * 116), 'last ' + r.tiles[2].wCm);
});

test('empty max height = unlimited (strips)', () => {
    const r = T.computeTiles(board(300, 400), { overlapCm: 2, maxWCm: 118, maxHCm: 0 });
    assert.strictEqual(r.rows, 1);
    assert.strictEqual(r.cols, 3);
});

test('names and codes: row letters, column numbers, row by row', () => {
    const r = T.computeTiles(board(300, 200), { overlapCm: 2, maxWCm: 118, maxHCm: 118 });
    assert.deepStrictEqual(r.tiles.map(t => t.code), ['A1', 'A2', 'A3', 'B1', 'B2', 'B3']);
    assert.strictEqual(r.tiles[3].name, 'Tile 04 (B1)');
    assert.strictEqual(T.rowLetter(26), 'AA');
});

test('overlap >= max size is rejected', () => {
    assert.throws(() => T.computeTiles(board(300, 50), { overlapCm: 120, maxWCm: 118 }));
});

test('A3 plan: landscape for wide art, image fits inside margins, tiles inside image', () => {
    const rect = board(300, 200);
    const r = T.computeTiles(rect, { overlapCm: 2, maxWCm: 118, maxHCm: 118 });
    const p = T.planLayout(rect, r);
    assert.ok(p.landscape);
    assert.ok(near(T.toCm(p.size[0]), 42) && near(T.toCm(p.size[1]), 29.7));
    const im = p.image;
    assert.ok(im.x >= 0 && im.y >= 0 && im.x + im.w <= p.size[0] + 1e-6 && im.y + im.h <= p.size[1] + 1e-6);
    assert.ok(near(im.w / im.h, 300 / 200, 1e-9), 'aspect kept');
    p.tiles.forEach(t => {
        assert.ok(t.x >= im.x - 1e-6 && t.y >= im.y - 1e-6, 'tile inside image');
        assert.ok(t.x + t.w <= im.x + im.w + 1e-6 && t.y + t.h <= im.y + im.h + 1e-6);
    });
    assert.ok(p.footer.text.indexOf('6 panels') === 0, p.footer.text);
});

test('A3 plan: portrait for tall art', () => {
    const rect = board(100, 300);
    const r = T.computeTiles(rect, { overlapCm: 2, maxWCm: 118, maxHCm: 118 });
    assert.ok(!T.planLayout(rect, r).landscape);
});

test('plan spots: first is right of the artboard with a gap, top aligned', () => {
    const rect = board(300, 200);
    const s = T.planSpots(rect, [cm(42), cm(29.7)], 3);
    assert.ok(near(s[0][0], cm(303)) && near(s[0][1], 0));
});

test('label template fills every token', () => {
    const r = T.computeTiles(board(300, 200), { overlapCm: 2, maxWCm: 118, maxHCm: 118 });
    const t = r.tiles[4]; // B2
    const s = T.formatLabel('Panel {n}/{total} ({code}) row {row} col {col} {size} {file} {date} {nope}', t, r,
        { file: 'wall.ai', date: '2026-10-26' });
    assert.strictEqual(s, 'Panel 5/6 (B2) row B col 2 101.3 x 101 cm wall.ai 2026-10-26 {nope}');
});

test('labels stay out of the overlap strips (else they print on the neighbour too)', () => {
    const r = T.computeTiles(board(300, 200), { overlapCm: 2, maxWCm: 118, maxHCm: 118 });
    const spots = T.labelSpots(r, { position: 'bl', marginCm: 1 });
    r.tiles.forEach((t, i) => {
        const sp = spots[i];
        // inside this tile
        assert.ok(sp.x > t.rect[0] && sp.x < t.rect[2] && sp.y < t.rect[1] && sp.y > t.rect[3], t.code);
        // not inside any other tile
        r.tiles.forEach((u, j) => {
            if (j === i) return;
            const inside = sp.x >= u.rect[0] && sp.x <= u.rect[2] && sp.y <= u.rect[1] && sp.y >= u.rect[3];
            assert.ok(!inside, t.code + ' label falls on ' + u.code);
        });
    });
    // A2 has a neighbour on the left: inset = 2 cm overlap + 1 cm margin
    assert.ok(near(T.toCm(spots[1].x - r.tiles[1].rect[0]), 3));
    // A1 has no neighbour on the left: just the margin
    assert.ok(near(T.toCm(spots[0].x - r.tiles[0].rect[0]), 1));
});

test('label positions: corners and centre', () => {
    const r = T.computeTiles(board(100, 80), { overlapCm: 2, maxWCm: 118, maxHCm: 118 });
    const t = r.tiles[0];
    const tr = T.labelSpots(r, { position: 'tr', marginCm: 1 })[0];
    assert.strictEqual(tr.h, 'right');
    assert.strictEqual(tr.v, 'top');
    assert.ok(near(T.toCm(t.rect[2] - tr.x), 1) && near(T.toCm(t.rect[1] - tr.y), 1));
    const c = T.labelSpots(r, { position: 'c' })[0];
    assert.ok(near(c.x, (t.rect[0] + t.rect[2]) / 2) && c.h === 'center' && c.v === 'middle');
});

test('bleed: artboard = trim + 5 mm every side', () => {
    const r = T.computeTiles(board(300, 200), { overlapCm: 2, maxWCm: 118, maxHCm: 118, bleedCm: 0.5 });
    r.tiles.forEach(t => {
        assert.ok(near(T.toCm(t.rect[0] - t.bleedRect[0]), 0.5) && near(T.toCm(t.bleedRect[2] - t.rect[2]), 0.5));
        assert.ok(near(T.toCm(t.bleedRect[1] - t.rect[1]), 0.5) && near(T.toCm(t.rect[3] - t.bleedRect[3]), 0.5));
    });
});

test('bleed counts against the max: printed panel (trim + 2 x bleed) <= 118 cm', () => {
    const r = T.computeTiles(board(117, 50), { overlapCm: 2, maxWCm: 118, bleedCm: 0.5 });
    assert.strictEqual(r.cols, 1, '117 + 1 = 118 printed fits');
    const r2 = T.computeTiles(board(117.5, 50), { overlapCm: 2, maxWCm: 118, bleedCm: 0.5 });
    assert.strictEqual(r2.cols, 2);
    r2.tiles.forEach(t => assert.ok(t.wCm + 1 <= 118 + 1e-9));
    const r3 = T.computeTiles(board(117.5, 50), { overlapCm: 2, maxWCm: 118, bleedCm: 0.5, maxIncludesBleed: false });
    assert.strictEqual(r3.cols, 1, 'switched off: trim alone is limited');
});

test('scale 1:10: a 30 x 20 cm artboard is a 300 x 200 cm job, same panels as 1:1', () => {
    const one = T.computeTiles(board(300, 200), { overlapCm: 2, maxWCm: 118, maxHCm: 118, bleedCm: 0.5 });
    const ten = T.computeTiles(board(30, 20), { overlapCm: 2, maxWCm: 118, maxHCm: 118, bleedCm: 0.5, scale: 10 });
    assert.strictEqual(ten.cols, one.cols);
    assert.strictEqual(ten.rows, one.rows);
    assert.ok(near(ten.widthCm, 300) && near(ten.heightCm, 200));
    ten.tiles.forEach((t, i) => {
        assert.ok(near(t.wCm, one.tiles[i].wCm, 1e-6), 'real size');
        assert.ok(near(t.rect[2] - t.rect[0], (one.tiles[i].rect[2] - one.tiles[i].rect[0]) / 10, 1e-6), 'doc size is 1/10');
    });
    // overlap in the file: 2 mm
    assert.ok(near(T.toCm(ten.tiles[0].rect[2] - ten.tiles[1].rect[0]), 0.2));
    assert.ok(T.planLayout(board(30, 20), ten).footer.text.indexOf('1:10') > 0);
});

test('scale 1:10: labels keep the real 1 cm margin + 2 cm overlap (0.3 cm in the file)', () => {
    const ten = T.computeTiles(board(30, 20), { overlapCm: 2, maxWCm: 118, maxHCm: 118, scale: 10 });
    const sp = T.labelSpots(ten, { position: 'bl', marginCm: 1 });
    assert.ok(near(T.toCm(sp[1].x - ten.tiles[1].rect[0]), 0.3));
});

process.exit(failures ? 1 : 0);
