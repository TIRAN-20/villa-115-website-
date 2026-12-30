#!/usr/bin/env python3
"""Makes the photo package for the owner: the website photos in full size plus PROMPT.txt for enhancing them in an image tool.

    python prompts.py PROJECT "07: Keep exactly four chairs and three woven lamps." "03: Keep the painting exactly."   -> PROJECT/work/photos-to-enhance.zip

One extra line per photo that the site uses: what an image tool likes to change there (number of chairs, a pattern, a painting, a flower).
"""
import json, os, sys, zipfile
root = sys.argv[1] if len(sys.argv) > 1 else sys.exit(__doc__); extra = dict(a.split(':', 1) for a in sys.argv[2:]); L = json.load(open(os.path.join(root, 'listing.json'))); use = [p for p in L['photos'] if p['file'][:2] in extra] or L['photos']
text = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'photo-prompt.txt')).read(); width = max(len(p['file']) for p in use) + 2; lines = []
for p in use: w, h = p['size']; lines.append(p['file'][:-4].ljust(width) + ('Vertical photo, keep it vertical. ' if h > w else '') + extra.get(p['file'][:2], '').strip())
out = os.path.join(root, 'work', 'photos-to-enhance.zip'); os.makedirs(os.path.dirname(out), exist_ok=True)
with zipfile.ZipFile(out, 'w', zipfile.ZIP_STORED) as z: z.writestr('PROMPT.txt', text.replace('{{PHOTOS}}', '\n'.join(lines))); [z.write(os.path.join(root, 'photos', p['file']), p['file']) for p in use]
print(out, len(use), 'photos,', round(os.path.getsize(out) / 1e6, 1), 'MB')
