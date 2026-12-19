#!/bin/bash
# Removes the Tile Maker panel link. --debug-off also turns CEP debug mode off, which stops ALL
# personal panels from loading.
set -euo pipefail

DEST="$HOME/Library/Application Support/Adobe/CEP/extensions/tile-maker"
rm -f "$DEST"
echo "Removed $DEST"

if [ "${1:-}" = "--debug-off" ]; then
    for v in 9 10 11 12 13; do defaults delete "com.adobe.CSXS.$v" PlayerDebugMode 2>/dev/null || true; done
    echo "CEP debug mode turned off."
fi
