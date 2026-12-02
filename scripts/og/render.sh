#!/usr/bin/env bash
# Render the link-preview cards from scripts/og/card.html with headless Chrome (macOS).
#   bash scripts/og/render.sh
# Writes assets/og-card-co.png (cozelo.co) and assets/og-card-mkt.png (for cozelomarketing.com,
# which lives in its own repo: copy that file to its /assets/). Both are 2400 x 1260 (2x), so the
# card stays sharp on Retina screens. After changing a card, bump ?v= on og:image in the pages so
# iMessage, LinkedIn and Slack fetch the new one.
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
for site in co mkt; do
  "$chrome" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 \
    --window-size=1200,630 --virtual-time-budget=8000 --allow-file-access-from-files \
    --screenshot="$root/assets/og-card-$site.png" "file://$root/scripts/og/card.html?site=$site" 2>/dev/null
  echo "assets/og-card-$site.png"
done
