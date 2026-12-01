"""Measure seven representative online assets with fresh HTTP requests, four at a time."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import statistics
import time
from urllib.request import urlopen

parser = argparse.ArgumentParser()
parser.add_argument('--base', default='https://hanari05.github.io/TheLastStarGame_Herizon_GGG/')
parser.add_argument('--runs', type=int, default=3)
parser.add_argument('--output', type=Path)
args = parser.parse_args()
paths = ['assets/images/ui/logo.webp', 'assets/images/story/story-panel-5.webp',
         'assets/images/ui/panel-paper.svg', 'assets/images/ui/ribbon.svg',
         'assets/images/backgrounds/map_1.webp', 'assets/images/blocks/soil_block.webp',
         'assets/images/ui/star-character.webp']

def fetch(path):
    start = time.perf_counter()
    with urlopen(args.base.rstrip('/') + '/' + path, timeout=30) as response:
        body = response.read()
    return dict(path=path, bytes=len(body), seconds=round(time.perf_counter() - start, 3))

samples = []
for trial in range(args.runs):
    start = time.perf_counter()
    with ThreadPoolExecutor(max_workers=4) as pool:
        files = list(pool.map(fetch, paths))
    sample = dict(seconds=round(time.perf_counter() - start, 3),
                  bytes=sum(item['bytes'] for item in files), files=files)
    samples.append(sample)
    print(json.dumps(dict(trial=trial + 1, **sample)), flush=True)
if args.output:
    args.output.write_text(json.dumps(samples, indent=2) + '\n', encoding='utf-8')
print('Median seconds:', statistics.median(sample['seconds'] for sample in samples))
