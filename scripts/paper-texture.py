"""Original, deterministic, tileable paper grain. No source images or network."""
from pathlib import Path
import random
from PIL import Image, ImageDraw

SIZE = 256
seed = random.Random(17072263)
paper = Image.new("RGBA", (SIZE, SIZE))
paper.putdata([
    (89, 67, 45, seed.randrange(2, 17)) if seed.random() < .76
    else (255, 253, 244, seed.randrange(8, 35))
    for _ in range(SIZE * SIZE)
])
# Wrap every fibre across the tile boundary, so the repeated tile has no seams.
fibres = Image.new("RGBA", (SIZE, SIZE))
draw = ImageDraw.Draw(fibres)
for _ in range(130):
    x, y = seed.randrange(SIZE), seed.randrange(SIZE)
    dx, dy = seed.randrange(3, 15), seed.randrange(-3, 4)
    color = (114, 88, 61, seed.randrange(7, 23))
    for ox in (-SIZE, 0, SIZE):
        for oy in (-SIZE, 0, SIZE):
            draw.line([(x+ox, y+oy), (x+dx/2+ox, y+dy/2+.6+oy), (x+dx+ox, y+dy+oy)], fill=color)
paper = Image.alpha_composite(paper, fibres)
output = Path(__file__).resolve().parents[1] / "src/assets/paper-grain.png"
output.parent.mkdir(parents=True, exist_ok=True)
paper.quantize(colors=32, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(output, optimize=True)
print(f"Paper grain: {output.stat().st_size} bytes; {SIZE}×{SIZE}; seed 17072263")
