"""Builds the soft-focus background photos used behind the app.

Run from `susistudio/frontend`:  python3 tools/make-backdrops.py   (needs Pillow)

The occasion thumbnails in public/collections are small wide strips, so they are cropped,
enlarged and heavily blurred into warm colour atmospheres. The two large studio photos get a
lighter blur for the app (the login page uses the sharp originals from public/art).
"""
from pathlib import Path
from PIL import Image, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parent.parent / 'public'
OUT = ROOT / 'backdrops'
OUT.mkdir(exist_ok=True)
W, H = 1600, 900


def cover(im, w=W, h=H):
    """Scale and centre-crop to exactly w x h."""
    k = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    left, top = (im.width - w) // 2, (im.height - h) // 2
    return im.crop((left, top, left + w, top + h))


def soft(src, name, radius, saturation=1.15, contrast=1.0, crop_x=0.5):
    im = Image.open(src).convert('RGB')
    if im.width / im.height > 2.2:  # thin strip: keep the most interesting 16:9 window
        win = round(im.height * W / H)
        left = round((im.width - win) * crop_x)
        im = im.crop((left, 0, left + win, im.height))
    im = cover(im)
    im = im.filter(ImageFilter.GaussianBlur(radius))
    im = ImageEnhance.Color(im).enhance(saturation)
    im = ImageEnhance.Contrast(im).enhance(contrast)
    path = OUT / f'{name}.webp'
    im.save(path, 'WEBP', quality=72, method=6)
    print(f'{path.name:22} {path.stat().st_size // 1024:>4} KB')


soft(ROOT / 'art/login-studio.webp', 'camera-soft', 9, 1.1)
soft(ROOT / 'art/agreement-satin.webp', 'satin-soft', 9, 1.05)
soft(ROOT / 'collections/wedding.webp', 'wedding', 26, 1.25, 1.05, 0.55)
soft(ROOT / 'collections/engagement.webp', 'engagement', 26, 1.25, 1.05, 0.5)
soft(ROOT / 'collections/birthday.webp', 'birthday', 26, 1.3, 1.05, 0.55)
soft(ROOT / 'collections/puberty.webp', 'puberty', 26, 1.25, 1.05, 0.6)
