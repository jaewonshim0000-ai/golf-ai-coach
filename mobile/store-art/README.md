# Store and brand art

The icon is the in-app mark (the white pennant from `components/auth/auth-shell.tsx`) on the hero art's green (`public/hero/green.svg`), in the redesign's olive palette.

| File | What it is |
|---|---|
| `icon.svg` | The icon, full bleed. Source for every icon file. `app/icon.svg` is the same with its corners cut. |
| `brand/mark.png` | The icon with rounded corners, 1024 × 1024, transparent corners. |
| `brand/logo-light.png`, `brand/logo-dark.png` | Mark and name, for light and dark backgrounds, transparent. |
| `frame.html` | Store screenshot frame: caption, subtitle, phone. |
| `feature.html`, `og.html`, `brand.html` | Play feature graphic, link preview image, logo lockup. |
| `shoot.mjs` | Screenshots a page with headless Chrome at any size and pixel ratio. |
| `export-icons.py` | Writes every icon file the apps, the website and the stores use. |

## Changing the icon

1. Edit `icon.svg` (and `app/icon.svg` to match).
2. Start headless Chrome: `chrome --headless=new --remote-debugging-port=9333 --allow-file-access-from-files`.
3. Render two 1024 masters into a folder:
   `node shoot.mjs <dir> 1024 1024 1 "full=file:///<this folder>/icon.html?r=0" "round=file:///<this folder>/icon.html?r=22.5"`.
   Render at 1024 and let the script scale down: Chrome won't lay out windows smaller than about 500 px.
4. `python export-icons.py <dir>`.

The Android app's launcher icons only change in a new `.aab` build. That build is needed anyway once the domain is chosen.
