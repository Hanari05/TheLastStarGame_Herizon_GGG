"""Build full-resolution WebP runtime copies. Requires Pillow; originals stay intact."""
from pathlib import Path
from PIL import Image, ImageChops, ImageStat
import base64
import io
import json
import math
import re

ROOT = Path(__file__).resolve().parents[1]
manifest = ROOT / 'tools/asset-sizes.json'
previous = {record['runtime']: record for record in json.loads(manifest.read_text(encoding='utf-8'))} if manifest.exists() else {}
records = []

for folder in ['backgrounds', 'story', 'ui', 'blocks']:
    for source in sorted((ROOT / 'assets/images' / folder).glob('*.png')):
        if source.name in ['memory-home-v1.png', 'memory-sea-v1.png']:
            continue  # Archived artwork is not requested by the game.
        image = Image.open(source).convert('RGBA')
        target = source.with_suffix('.webp')
        lossless = folder in ['ui', 'blocks']
        image.save(target, 'WEBP', lossless=lossless, quality=94, method=6, exact=True)
        decoded = Image.open(target).convert('RGBA')
        assert decoded.size == image.size
        assert decoded.getchannel('A').tobytes() == image.getchannel('A').tobytes()
        if lossless:
            assert decoded.tobytes() == image.tobytes(), source
        difference = ImageStat.Stat(ImageChops.difference(image.convert('RGB'), decoded.convert('RGB')))
        mse = sum(value * value for value in difference.rms) / 3
        psnr = round(10 * math.log10(255 * 255 / mse), 2) if mse else None
        record = dict(source=str(source.relative_to(ROOT)).replace('\\', '/'),
                      runtime=str(target.relative_to(ROOT)).replace('\\', '/'),
                      width=image.width, height=image.height, lossless=lossless,
                      before=source.stat().st_size, after=target.stat().st_size, psnr=psnr)
        records.append(record)
        print(json.dumps(record), flush=True)

# Figma exported these SVGs as viewports onto the same 4544 x 5680 PNG.
# Copy only each visible rectangle; preserve every pixel and its SVG dimensions.
for name in ['panel-paper.svg', 'ribbon.svg']:
    target = ROOT / 'assets/images/ui' / name
    svg = target.read_text(encoding='utf-8')
    x, y, width, height = map(int, re.search(r'viewBox="([^"]+)"', svg).group(1).split())
    data = base64.b64decode(re.search(r'data:image/[^;]+;base64,([^"\s]+)', svg).group(1))
    crop = Image.open(io.BytesIO(data)).convert('RGBA').crop((x, y, x + width, y + height))
    output = io.BytesIO()
    crop.save(output, 'WEBP', lossless=True, method=6, exact=True)
    assert Image.open(io.BytesIO(output.getvalue())).convert('RGBA').tobytes() == crop.tobytes()
    encoded = base64.b64encode(output.getvalue()).decode('ascii')
    result = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
              f'viewBox="0 0 {width} {height}"><image width="{width}" height="{height}" '
              f'href="data:image/webp;base64,{encoded}"/></svg>\n')
    runtime = str(target.relative_to(ROOT)).replace('\\', '/')
    records.append(dict(runtime=runtime,
                        width=width, height=height, lossless=True,
                        before=max(target.stat().st_size, previous.get(runtime, {}).get('before', 0)),
                        after=len(result.encode('utf-8'))))
    target.write_text(result, encoding='utf-8', newline='\n')

manifest.write_text(json.dumps(records, indent=2) + '\n', encoding='utf-8')
print('TOTAL', sum(r['before'] for r in records), '->', sum(r['after'] for r in records), flush=True)
