#!/bin/bash
# Installs the Tile Maker panel for the current user (no admin needed).
# - links this folder into ~/Library/Application Support/Adobe/CEP/extensions
# - turns on CEP debug mode so Illustrator loads unsigned (personal) panels
set -euo pipefail

SRC="$(cd "$(dirname "$0")" && pwd)"
DEST="$HOME/Library/Application Support/Adobe/CEP/extensions/tile-maker"

mkdir -p "$(dirname "$DEST")"
if [ -e "$DEST" ] || [ -L "$DEST" ]; then rm -f "$DEST"; fi
ln -s "$SRC" "$DEST"

for v in 9 10 11 12 13; do defaults write "com.adobe.CSXS.$v" PlayerDebugMode 1; done

echo "Installed: $DEST -> $SRC"
echo "Restart Illustrator, then open Window > Extensions (Legacy) > Tile Maker."
