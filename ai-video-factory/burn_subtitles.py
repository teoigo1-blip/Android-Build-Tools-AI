"""Burn UTF-8 SRT captions into an MP4 offline, without overwriting files."""
import argparse
import shutil
import subprocess
import tempfile
from pathlib import Path


def burn(video, subtitles, output):
    video, subtitles, output = (Path(p).resolve() for p in (video, subtitles, output))
    if output.suffix.lower() != '.mp4' or output.exists():
        raise ValueError('Expected a new MP4 output')
    if subtitles.suffix.lower() != '.srt':
        raise ValueError('Expected UTF-8 SRT subtitles')
    subtitles.read_text(encoding='utf-8-sig')
    ffmpeg = shutil.which('ffmpeg')
    if not ffmpeg:
        raise RuntimeError('FFmpeg is required')
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as work:
        shutil.copyfile(subtitles, Path(work) / 'captions.srt')
        subprocess.run([ffmpeg, '-v', 'error', '-nostdin', '-n', '-i', str(video),
                        '-map', '0:v:0', '-map', '0:a:0?', '-vf', 'subtitles=captions.srt',
                        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20',
                        '-c:a', 'copy', '-movflags', '+faststart', str(output)],
                       cwd=work, check=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('video', 'subtitles', 'output'):
        parser.add_argument(name)
    args = parser.parse_args()
    burn(args.video, args.subtitles, args.output)
