"""Check the worst paper-grain pixel, including the horizontal rule above it."""
from pathlib import Path
import re
from PIL import Image

root = Path(__file__).resolve().parents[1]
css = (root / "src/theme.css").read_text()
def token(name):
    value = re.search(r"--" + name + r":\s*#([0-9a-f]+)", css, re.I).group(1)
    return tuple(int(value[i:i+2], 16) for i in range(0, len(value), 2))
def luminance(rgb):
    channels = [v / 255 for v in rgb]
    linear = [v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in channels]
    return sum(v * w for v, w in zip(linear, (.2126, .7152, .0722)))
def contrast(a, b):
    low, high = sorted((luminance(a), luminance(b)))
    return (high + .05) / (low + .05)
def over(foreground, background, alpha):
    return tuple(f * alpha + b * (1-alpha) for f, b in zip(foreground, background))

texture = Image.open(root / "src/assets/paper-grain.png").convert("RGBA")
paper, rule = token("paper"), token("paper-rule")
pixels = texture.get_flattened_data() if hasattr(texture, "get_flattened_data") else texture.getdata()
backgrounds = [over(rule[:3], over(pixel[:3], paper, pixel[3]/255), rule[3]/255) for pixel in pixels]
for foreground in ("ink", "accent", "muted"):
    minimum = min(contrast(token(foreground), bg) for bg in backgrounds)
    print(f"{foreground}: {minimum:.3f}:1 (worst pixel including grain and rule)")
    assert minimum >= 4.5, f"Text contrast below AA: {foreground}"
boundary = contrast(token("control-border"), token("panel"))
print(f"control boundary: {boundary:.3f}:1")
assert boundary >= 3
