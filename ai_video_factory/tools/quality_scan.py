import argparse
import json
import re
import subprocess
from pathlib import Path


def scan(path):
    cmd = ['ffmpeg', '-nostdin', '-hide_banner', '-xerror', '-i', str(Path(path).resolve()), '-map', '0:v:0', '-map', '0:a:0', '-vf', 'blackdetect=d=1,freezedetect=n=-60dB:d=2', '-af', 'silencedetect=n=-50dB:d=2', '-f', 'null', '-']
    p = subprocess.run(cmd, capture_output=True, text=True, errors='replace')
    events = {key: re.findall(pattern, p.stderr) for key, pattern in {'black': r'black_start:([\d.]+)', 'freeze': r'freeze_start:\s*([\d.]+)', 'silence': r'silence_start:\s*([\d.]+)'}.items()}
    return {'ok': p.returncode == 0 and not any(events.values()), 'decode_exit': p.returncode, 'events': events}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('video')
    result = scan(parser.parse_args().video)
    print(json.dumps(result))
    raise SystemExit(0 if result['ok'] else 1)
