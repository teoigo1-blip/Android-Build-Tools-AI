"""Offline validation of final MP4 deliverables using FFprobe and FFmpeg."""
import argparse
import json
import subprocess
from pathlib import Path


def validate(path, vertical=False, ffprobe='ffprobe', ffmpeg='ffmpeg'):
    path = Path(path).resolve(strict=True)
    if path.suffix.lower() != '.mp4':
        raise ValueError('Expected MP4')
    info = json.loads(subprocess.check_output([ffprobe, '-v', 'error', '-show_streams', '-show_format', '-of', 'json', str(path)], timeout=60))
    video = next((s for s in info['streams'] if s['codec_type'] == 'video'), {})
    audio = next((s for s in info['streams'] if s['codec_type'] == 'audio'), {})
    expected = (1080, 1920) if vertical else (1920, 1080)
    if (video.get('width'), video.get('height')) != expected:
        raise ValueError('Incorrect dimensions')
    if video.get('codec_name') != 'h264' or video.get('pix_fmt') != 'yuv420p' or audio.get('codec_name') != 'aac':
        raise ValueError('Expected H264/yuv420p and AAC')
    vd, ad = float(video['duration']), float(audio['duration'])
    if not (vd > 0 and ad > 0 and abs(vd-ad) <= 0.25):
        raise ValueError('Audio/video duration mismatch')
    subprocess.run([ffmpeg, '-v', 'error', '-xerror', '-i', str(path), '-map', '0:v:0', '-map', '0:a:0', '-f', 'null', '-'], check=True, timeout=1800)
    return {'width': expected[0], 'height': expected[1], 'video_seconds': vd, 'audio_seconds': ad, 'decoded': True}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('path')
    parser.add_argument('--vertical', action='store_true')
    args = parser.parse_args()
    print(json.dumps(validate(args.path, args.vertical), indent=2))
