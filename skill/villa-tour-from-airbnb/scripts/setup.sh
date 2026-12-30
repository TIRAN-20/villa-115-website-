#!/bin/bash
# One command for everything the job needs. About a minute. Safe to run again.
#   bash setup.sh PROJECT        PROJECT = the folder of the website's repository (may be empty)
# Copies the starter in (never over files that are there already), installs Blender as a Python module, the denoiser, OpenCV, and the web tools.
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd); [ $# -eq 1 ] || { sed -n 2,4p "$0"; exit 1; }
mkdir -p "$1"; root=$(cd "$1" && pwd); venv=${VILLA_VENV:-$HOME/.cache/villa-tour/venv}
[ -e "$root/src/main.js" ] && [ ! -e "$root/villa/kit.py" ] && { echo "! $root already holds another website. Use an empty folder or a new repository, or ask the owner."; exit 1; }
cp -rn "$here/assets/starter/." "$root/" 2>/dev/null || true
[ -e "$root/.gitignore" ] || cp "$root/gitignore.txt" "$root/.gitignore"; rm -f "$root/gitignore.txt"
log=$(mktemp -d)
python_side() {
  if [ ! -x "$venv/bin/python" ]; then command -v uv >/dev/null || pip install -q uv; uv venv -q --python 3.13 "$venv"; fi
  uv pip install -q --python "$venv/bin/python" "bpy>=5.1,<6" numpy scipy opencv-python-headless pillow oidn
  "$venv/bin/python" -c "import bpy, cv2, scipy, PIL, oidn; print('Blender', bpy.app.version_string, 'ready')"
}
web_side() { cd "$root"; npm ci --no-audit --no-fund --loglevel=error >/dev/null; npm i --no-save --no-audit --no-fund --loglevel=error sharp meshoptimizer >/dev/null; [ -d /opt/node-tools/node_modules/playwright ] || { npm i --no-save --no-audit --no-fund --loglevel=error sharp meshoptimizer playwright >/dev/null; npx playwright install chromium >/dev/null; }; echo "web tools ready"; }
python_side >"$log/py" 2>&1 & a=$!; web_side >"$log/web" 2>&1 & b=$!
ok=0; wait $a || { ok=1; echo "! Python side failed:"; tail -n 5 "$log/py"; }; wait $b || { ok=1; echo "! Web side failed:"; tail -n 5 "$log/web"; }
tail -qn 1 "$log/py" "$log/web"; echo "PY=$venv/bin/python"; echo "$(nproc) cores, $(free -g 2>/dev/null | awk '/Mem/{print $2}') GB memory"; exit $ok
