"""Offline black-screen quality gate for rendered videos."""
import re
import subprocess
from pathlib import Path


def black_intervals(path, ffmpeg='ffmpeg'):
    path = Path(path).resolve(strict=True)
    result = subprocess.run([ffmpeg, '-nostdin', '-hide_banner', '-v', 'info', '-xerror', '-i', str(path), '-map', '0:v:0', '-an', '-vf', 'blackdetect=d=0.5:pic_th=0.98:pix_th=0.10', '-f', 'null', '-'], capture_output=True, text=True, errors='replace', check=True, timeout=1800)
    return [tuple(map(float, m)) for m in re.findall(r'black_start:([\d.eE+-]+) black_end:([\d.eE+-]+) black_duration:([\d.eE+-]+)', result.stderr)]


def reject_black(path, ffmpeg='ffmpeg'):
    intervals = black_intervals(path, ffmpeg)
    if intervals:
        raise ValueError(f'Black video intervals: {intervals}')
    return intervals
