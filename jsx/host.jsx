// Tile Maker - Illustrator side (ExtendScript, ES3). The panel computes every rectangle and the
// plan layout (js/tiles.js); these functions only create artboards and draw.

var TM_PLAN = "Tiling plan";
var TM_LABELS = "Panel labels";

function tmQ(s) {
    return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[\r\n]/g, " ") + '"';
}

function tmIsTileName(n) {
    return /^Tile \d+ \(/.test(n) || n === TM_PLAN;
}

// Active artboard: {"ok":true,"doc":..,"index":..,"name":..,"rect":[l,t,r,b],"tiles":<existing tile artboards>}
function tmInfo() {
    if (app.documents.length === 0) return '{"ok":false,"error":"No document open"}';
    try {
        var doc = app.activeDocument;
        var i = doc.artboards.getActiveArtboardIndex();
        var ab = doc.artboards[i];
        var r = ab.artboardRect;
        var tiles = 0;
        for (var k = 0; k < doc.artboards.length; k++) if (tmIsTileName(doc.artboards[k].name)) tiles++;
        return '{"ok":true,"doc":' + tmQ(doc.name) + ',"index":' + i + ',"name":' + tmQ(ab.name) +
            ',"isTile":' + (tmIsTileName(ab.name) ? "true" : "false") +
            ',"rect":[' + r[0] + ',' + r[1] + ',' + r[2] + ',' + r[3] + '],"tiles":' + tiles + '}';
    } catch (e) {
        return '{"ok":false,"error":' + tmQ(e.message) + '}';
    }
}

// Removes tile artboards, the plan artboard and the plan layer. Returns "OK:<artboards removed>".
function tmRemove() {
    if (app.documents.length === 0) return "ERR:No document open";
    var doc = app.activeDocument, removed = 0;
    for (var i = doc.artboards.length - 1; i >= 0; i--) {
        if (doc.artboards.length <= 1) break;
        if (tmIsTileName(doc.artboards[i].name)) { doc.artboards.remove(i); removed++; }
    }
    var names = [TM_PLAN, TM_LABELS];
    for (var n = 0; n < names.length; n++) {
        try {
            var layer = doc.layers.getByName(names[n]);
            layer.locked = false;
            layer.visible = true;
            layer.remove();
        } catch (e) { /* layer not there */ }
    }
    return "OK:" + removed;
}

function tmColor(doc, r, g, b) {
    if (doc.documentColorSpace === DocumentColorSpace.CMYK) {
        var k = 1 - Math.max(r, g, b) / 255;
        var c = new CMYKColor();
        if (k >= 1) { c.cyan = 0; c.magenta = 0; c.yellow = 0; c.black = 100; return c; }
        c.cyan = (1 - r / 255 - k) / (1 - k) * 100;
        c.magenta = (1 - g / 255 - k) / (1 - k) * 100;
        c.yellow = (1 - b / 255 - k) / (1 - k) * 100;
        c.black = k * 100;
        return c;
    }
    var rgb = new RGBColor();
    rgb.red = r; rgb.green = g; rgb.blue = b;
    return rgb;
}

// PNG "screenshot" of one artboard (scale in %), or null.
function tmExportPng(doc, index, scale) {
    var stamp = "tile-maker-" + new Date().getTime();
    var f = new File(Folder.temp.fsName + "/" + stamp + ".png");
    var prev = doc.artboards.getActiveArtboardIndex();
    try {
        doc.artboards.setActiveArtboardIndex(index);
        var o = new ExportOptionsPNG24();
        o.artBoardClipping = true;
        o.antiAliasing = true;
        o.transparency = false;
        o.horizontalScale = scale;
        o.verticalScale = scale;
        doc.exportFile(f, ExportType.PNG24, o);
    } catch (e) {
        return null;
    } finally {
        doc.artboards.setActiveArtboardIndex(prev);
    }
    if (f.exists) return f;
    var found = Folder.temp.getFiles(stamp + "*.png"); // some versions add a suffix
    return found && found.length ? found[0] : null;
}

// spec: {srcIndex, tiles:[{name, rect}], plan:<tiles.planLayout>, spots:[[left, top], ...], exportScale}
// Returns "OK:<tiles>|<plan placed 1/0>|<image 1/0>" or "ERR:<message>".
function tmMake(spec) {
    if (app.documents.length === 0) return "ERR:No document open";
    var doc = app.activeDocument;
    var made = 0;
    // The source by its rectangle (indexes shift when old tiles were just removed).
    for (var a = 0; a < doc.artboards.length; a++) {
        var ar = doc.artboards[a].artboardRect, same = !tmIsTileName(doc.artboards[a].name);
        for (var q = 0; q < 4 && same; q++) same = Math.abs(ar[q] - spec.srcRect[q]) < 0.01;
        if (same) { spec.srcIndex = a; break; }
    }
    try {
        for (var i = 0; i < spec.tiles.length; i++) {
            var ab = doc.artboards.add(spec.tiles[i].rect);
            ab.name = spec.tiles[i].name;
            made++;
        }
    } catch (e) {
        return "ERR:Could not create " + spec.tiles[made].name + " (" + e.message + "). " + made + " tiles were made; use Remove tiles to undo.";
    }
    if (spec.labels && spec.labels.length) tmDrawLabels(doc, spec.labels, spec.labelStyle);
    if (!spec.plan) return "OK:" + made + "|0|0";

    // A3 plan artboard: first spot that fits on the canvas.
    var P = spec.plan, ox = 0, oy = 0, planIndex = -1;
    for (var s = 0; s < spec.spots.length && planIndex < 0; s++) {
        var sx = spec.spots[s][0], sy = spec.spots[s][1];
        try {
            var pab = doc.artboards.add([sx, sy, sx + P.size[0], sy - P.size[1]]);
            pab.name = TM_PLAN;
            planIndex = doc.artboards.length - 1;
            ox = sx; oy = sy;
        } catch (e2) { /* off the canvas: try the next spot */ }
    }
    if (planIndex < 0) return "OK:" + made + "|0|0";

    var layer;
    try { layer = doc.layers.getByName(TM_PLAN); } catch (e3) { layer = doc.layers.add(); layer.name = TM_PLAN; }
    layer.locked = false;
    layer.visible = true;
    doc.activeLayer = layer;

    // plan-local (x right, y down from the A3 top-left) -> document coordinates
    function X(x) { return ox + x; }
    function Y(y) { return oy - y; }
    var dark = tmColor(doc, 40, 40, 40), grey = tmColor(doc, 150, 150, 150);
    var palette = [[230, 57, 70], [29, 120, 200], [42, 157, 92], [240, 160, 30], [130, 80, 190], [20, 160, 170]];

    // White paper.
    var paper = layer.pathItems.rectangle(Y(0), X(0), P.size[0], P.size[1]);
    paper.filled = true; paper.fillColor = tmColor(doc, 255, 255, 255); paper.stroked = false;

    // The artwork "screenshot".
    var im = P.image, imageOk = 0;
    var png = tmExportPng(doc, spec.srcIndex, spec.exportScale);
    if (png) {
        try {
            var placed = layer.placedItems.add();
            placed.file = png;
            placed.width = im.w;
            placed.height = im.h;
            placed.left = X(im.x);
            placed.top = Y(im.y);
            placed.embed();
            imageOk = 1;
        } catch (e4) { /* drawn without the image */ }
        try { png.remove(); } catch (e5) { /* temp file */ }
    }
    var frame = layer.pathItems.rectangle(Y(im.y), X(im.x), im.w, im.h);
    frame.filled = false; frame.stroked = true; frame.strokeColor = grey; frame.strokeWidth = 0.5;

    // Panels: translucent fills (overlaps come out darker), outlines, number + size.
    for (var t = 0; t < P.tiles.length; t++) {
        var c = P.tiles[t], col = palette[t % palette.length];
        var rr = layer.pathItems.rectangle(Y(c.y), X(c.x), c.w, c.h);
        rr.filled = true; rr.fillColor = tmColor(doc, col[0], col[1], col[2]); rr.opacity = 18;
        rr.stroked = true; rr.strokeColor = tmColor(doc, col[0], col[1], col[2]); rr.strokeWidth = 0.75;
        var cx = c.x + c.w / 2, cy = c.y + c.h / 2;
        tmText(layer, c.label, P.labelPt, dark, X(cx), Y(cy - P.subPt * 0.7), true);
        tmText(layer, c.code + "  " + c.sub, P.subPt, dark, X(cx), Y(cy + P.labelPt * 0.55), true);
    }

    tmText(layer, P.title.text, P.title.size, dark, X(P.title.x), Y(P.title.y), false);
    var fbox = layer.pathItems.rectangle(Y(P.footer.y), X(P.footer.x), P.size[0] - 2 * P.footer.x, P.footer.size * 4);
    var foot = layer.textFrames.areaText(fbox);
    foot.contents = P.footer.text;
    foot.textRange.characterAttributes.size = P.footer.size;
    foot.textRange.characterAttributes.fillColor = dark;

    doc.artboards.setActiveArtboardIndex(planIndex);
    return "OK:" + made + "|1|" + imageOk;
}

// Panel labels on their own layer (hide or delete it before printing if needed).
// labels: [{text, x, y, h:'left'|'right'|'center', v:'top'|'bottom'|'middle'}] in document coordinates;
// style: {size, color:[r,g,b], box}.
function tmDrawLabels(doc, labels, style) {
    var layer;
    try { layer = doc.layers.getByName(TM_LABELS); } catch (e) { layer = doc.layers.add(); layer.name = TM_LABELS; }
    layer.locked = false;
    layer.visible = true;
    var col = tmColor(doc, style.color[0], style.color[1], style.color[2]);
    var white = tmColor(doc, 255, 255, 255);
    for (var i = 0; i < labels.length; i++) {
        var L = labels[i];
        var tf = layer.textFrames.add();
        tf.contents = L.text;
        tf.textRange.characterAttributes.size = style.size;
        tf.textRange.characterAttributes.fillColor = col;
        tf.textRange.paragraphAttributes.justification =
            L.h === "right" ? Justification.RIGHT : L.h === "center" ? Justification.CENTER : Justification.LEFT;
        var w = tf.width, h = tf.height;
        tf.left = L.h === "right" ? L.x - w : L.h === "center" ? L.x - w / 2 : L.x;
        tf.top = L.v === "top" ? L.y : L.v === "middle" ? L.y + h / 2 : L.y + h;
        if (style.box) {
            var pad = style.size * 0.3;
            var bg = layer.pathItems.rectangle(tf.top + pad, tf.left - pad, w + 2 * pad, h + 2 * pad);
            bg.filled = true; bg.fillColor = white; bg.stroked = false;
            bg.move(tf, ElementPlacement.PLACEAFTER);
        }
    }
}

// One PDF per tile artboard, with real bleed (bleedPt on every side) and optional crop marks.
// Saving a PDF from a script switches the open document to that PDF, so the .ai is saved first and
// the document is saved back to its .ai at the end (also after an error).
// Returns "OK:<count>|<folder>", "CANCEL" or "ERR:<message>".
function tmExportPdf(bleedPt, marks) {
    if (app.documents.length === 0) return "ERR:No document open";
    var doc = app.activeDocument;
    var orig;
    try { orig = doc.fullName; } catch (e) { orig = null; }
    if (!orig || !/\.ai$/i.test(orig.name)) return "ERR:Save the document as an .ai file first (File > Save), then export.";
    var tiles = [];
    for (var i = 0; i < doc.artboards.length; i++) {
        if (/^Tile \d+ \(/.test(doc.artboards[i].name)) tiles.push(i);
    }
    if (!tiles.length) return "ERR:No tile artboards. Make tiles first.";
    var folder = Folder.selectDialog("Folder for the panel PDFs", orig.parent);
    if (!folder) return "CANCEL";

    doc.save();
    var base = decodeURI(orig.name).replace(/\.ai$/i, "");
    var done = 0, err = null;
    try {
        for (var t = 0; t < tiles.length; t++) {
            var idx = tiles[t];
            var o = new PDFSaveOptions();
            o.preserveEditability = false;
            o.viewAfterSaving = false;
            o.artboardRange = String(idx + 1);
            o.bleedLink = true;
            o.bleedOffsetRect = [bleedPt, bleedPt, bleedPt, bleedPt];
            o.trimMarks = !!marks;
            var name = base + " - " + doc.artboards[idx].name + ".pdf";
            doc.saveAs(new File(folder.fsName + "/" + name), o);
            done++;
        }
    } catch (e2) {
        err = e2.message;
    }
    // Back to the .ai (the document is now the last PDF).
    try {
        doc.saveAs(orig, new IllustratorSaveOptions());
    } catch (e3) {
        return "ERR:Exported " + done + " PDFs, but could not switch back to " + decodeURI(orig.name) +
            " (" + e3.message + "). Use File > Save As to save it as .ai again.";
    }
    if (err) return "ERR:Stopped after " + done + " PDFs: " + err;
    return "OK:" + done + "|" + folder.fsName;
}

// Opens File > Document Setup (scripts can't set the document bleed themselves).
function tmDocumentSetup() {
    if (app.documents.length === 0) return "ERR:No document open";
    app.executeMenuCommand("document");
    return "OK";
}

// Point text; centred on (x, y) when centre, else top-left at (x, y). Document coordinates.
function tmText(layer, s, size, color, x, y, centre) {
    var tf = layer.textFrames.add();
    tf.contents = s;
    tf.textRange.characterAttributes.size = size;
    tf.textRange.characterAttributes.fillColor = color;
    if (centre) {
        tf.left = x - tf.width / 2;
        tf.top = y + tf.height / 2;
    } else {
        tf.left = x;
        tf.top = y;
    }
    return tf;
}
