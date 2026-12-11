"""Every icon file the apps, the website and the stores use, from two 1024 renders of
icon.svg (see README.md): full.png (square, full bleed) and round.png (corners cut).
Run with the folder holding them: python export-icons.py <render dir>"""
import sys
from pathlib import Path
from PIL import Image

src = Path(sys.argv[1])
root = Path(__file__).resolve().parents[2]
full = Image.open(src / "full.png").convert("RGBA")
round_ = Image.open(src / "round.png").convert("RGBA")
STONE = "#ece9e0"


def save(img, size, path, rgb=False):
    out = img.resize((size, size), Image.LANCZOS)
    if rgb:  # App Store icons must have no alpha channel
        out = out.convert("RGB")
    (root / path).parent.mkdir(parents=True, exist_ok=True)
    out.save(root / path)
    print(path, out.size, out.mode)


def splash(icon_size, canvas, path):
    bg = Image.new("RGB", (canvas, canvas), STONE)
    icon = round_.resize((icon_size, icon_size), Image.LANCZOS)
    bg.paste(icon, ((canvas - icon_size) // 2,) * 2, icon)
    bg.save(root / path)
    print(path, bg.size)


res = "mobile/android/app/src/main/res"
for density, launcher, maskable, splash_px in [
    ("mdpi", 48, 82, 300), ("hdpi", 72, 123, 450), ("xhdpi", 96, 164, 600),
    ("xxhdpi", 144, 246, 900), ("xxxhdpi", 192, 328, 1200),
]:
    save(round_, launcher, f"{res}/mipmap-{density}/ic_launcher.png")
    save(full, maskable, f"{res}/mipmap-{density}/ic_maskable.png")
    save(round_, splash_px, f"{res}/drawable-{density}/splash.png")

save(full, 512, "mobile/android/store_icon.png")  # Play rounds it itself
save(full, 1024, "mobile/ios/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png", rgb=True)
for name in ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"):
    splash(560, 2732, f"mobile/ios/ios/App/App/Assets.xcassets/Splash.imageset/{name}")

save(round_, 192, "public/icon-192.png")
save(round_, 512, "public/icon-512.png")
save(full, 512, "public/icon-maskable-512.png")
save(full, 180, "app/apple-icon.png", rgb=True)  # iOS rounds home-screen icons
save(round_, 1024, "mobile/store-art/brand/mark.png")
