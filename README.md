# Tile Maker

An Illustrator panel that splits one artboard into overlapping panel artboards (tiles) for large prints
and wall graphics, and adds an A3 tiling plan.

- **Default panels:** at most 118 × 118 cm each, with a 2 cm overlap between neighbours.
- **Panel sizes:** all panels are equal by default, or full-size panels with a smaller last one.
- **Panels are artboards:** each panel is an artboard placed exactly over its part of the artwork, so
  exporting artboards gives one file per panel. The artwork itself is not changed.
- **A3 tiling plan:** a new A3 artboard next to the original (landscape for wide art, portrait for tall). It shows:
  - a picture of the artwork, rendered from the artboard
  - every panel drawn on top in its own colour; overlaps show darker
  - the panel number and code in each panel, with its size (rows A, B, … top to bottom; columns 1, 2, … left to right)
  - a summary line: panel count, sizes, overlap and artwork size
- **Illustrator:** 2019 or newer. The panel doesn't need Node.js.

## Install

```bash
./install.sh
```

Restart Illustrator, then open **Window > Extensions (Legacy) > Tile Maker**.

The script links this folder into your Adobe extensions folder and turns on Adobe's debug setting, which lets
Illustrator load unsigned panels. It is for macOS. `./uninstall.sh` removes the panel.

## Use

1. Click the artboard with the artwork. The panel shows its name and size.
2. Check overlap, maximum width and height, and panel sizes. The preview updates as you type.
   - Leave **Max height** empty for no height limit, for example strips from a roll.
3. Press **Make tiles**.
4. Export the panels with **File > Export > Export As…**, tick **Use Artboards**, and choose the range of tile artboards.
   Or use File > Export > Export for Screens.
5. **Remove tiles** deletes all tile artboards, the plan artboard and the "Tiling plan" layer, so you can try other settings.
   *Replace existing tiles* (on by default) does this automatically when you press Make tiles.

## Bleed

Panel artboards are the exact (trimmed) panel size. The bleed (default 5 mm) is real bleed, added when you
export:

- **Export panels as PDF** saves one PDF per tile artboard with the bleed on every side, plus crop marks if
  ticked. Files are named `<document> - Tile 01 (A1).pdf`, and you choose the folder.
  - **The .ai is saved first.** Saving a PDF from a script switches the open document to that PDF, so the
    panel saves the .ai, exports, then saves the document back as the .ai. It needs a document that has been
    saved as .ai at least once.
- **Inner edges** bleed into the neighbouring artwork automatically. At the **outer edges** of the job, the
  artwork must run past the original artboard by the bleed; the panel reminds you.
- **The red bleed line on screen:** set File > Document Setup > Bleed (the **Doc Setup…** button opens it).
  Illustrator doesn't let scripts set this value.
- **Max size includes the bleed** (on by default): the max size limits the *printed* panel. With 118 cm and
  5 mm bleed, panels are at most 117 cm plus 2 × 5 mm. Untick it if the limit is for the trimmed panel only.
- **Add bleed to the artboard size** (off by default): makes each artboard trim + bleed instead. This is only
  for exports that can't carry bleed (PNG, TIFF). Don't combine it with the PDF export, or the bleed is added twice.

## Scale (1:10 and others)

**Drawn at** says how the file relates to the real job: 1:1, 1:5, 1:10 or 1:20. At 1:10 a 30 × 20 cm artboard
is a 300 × 200 cm job. Everything you type stays in **real-world** units (overlap 2 cm, max 118 cm, bleed 5 mm,
label size in pt as printed), and the panel converts it to the file's scale:

- At 1:10 the file gets a 2 mm overlap, a 0.5 mm bleed and 2.4 pt labels.
- The panel list, the summary and the A3 plan show real sizes.
- The plan notes "print at 1000%".

## Panel labels

Tick **Add a label to every panel** to print a label on each panel:

- **Label:** a template, by default `Panel {n}/{total} ({code})`, which gives "Panel 3/6 (A3)".
- **Custom text:** a second line, for example the job name or "this side up". It can use the same fill-ins.
- **Fill-ins:** `{n}` panel number, `{total}`, `{code}` (A1), `{row}` (A), `{col}` (1), `{size}` (panel size in cm),
  `{file}` (document name), `{date}`.
- **Position:** bottom left / right, top left / right, or centre. Labels sit 1 cm inside the panel and are kept
  clear of the 2 cm overlaps: a label inside an overlap would also print on the neighbouring panel.
- **Style:** size in pt, black / white / magenta, and an optional white box behind the text.
- **Layer:** labels go on their own **Panel labels** layer. Hide or delete it if a print shouldn't show them.
  Remove tiles deletes it too.

The preview marks each label's position in pink.

## Notes

- Tile artboards are named `Tile 01 (A1)`, `Tile 02 (A2)`, …, and the plan is `Tiling plan`. Remove tiles only touches artboards with those names.
- **Where the plan goes:** to the right of the original. If there's no room on Illustrator's canvas there, it goes below, left or above instead.
- **Plan layer:** the plan's drawing sits on its own layer, "Tiling plan". The picture is embedded, so the file doesn't depend on a temp file.
- **Size limit:** Illustrator's maximum artboard size is 577 cm. Artwork larger than that must be in a Large Canvas document.

## Tests

```bash
node test/test.js
```

The tests cover tiling math, overlaps, edge cases (exactly 118 cm), naming, and the A3 plan layout.

MIT licence.
