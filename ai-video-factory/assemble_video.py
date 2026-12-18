"""Offline assembly of Blender PNG frames; audio must fit the animation."""
import argparse
import json
import subprocess
from pathlib import Path
from fractions import Fraction


def assemble(folder, output, fps=24, audio=None, subtitles=None):
    folder, output = Path(folder).resolve(), Path(output).resolve()
    fps = Fraction(str(fps))
    if fps <= 0 or output.suffix.lower() != '.mp4':
        raise ValueError('Positive FPS and MP4 output required')
    frames = sorted(folder.glob('frame_*.png'))
    if not frames or any(p.name != f'frame_{i:04d}.png' or not p.stat().st_size for i,p in enumerate(frames,1)):
        raise ValueError('Expected consecutive nonempty frame_0001.png onwards')
    duration = len(frames)/float(fps)
    cmd = ['ffmpeg','-v','error','-nostdin','-n','-framerate',str(fps),'-start_number','1','-i',str(folder/'frame_%04d.png')]
    if audio:
        audio = Path(audio).resolve()
        probe = subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','json',str(audio)])
        if float(json.loads(probe)['format']['duration']) > duration + 0.001:
            raise ValueError('Audio exceeds animation duration')
        cmd += ['-i',str(audio)]
    if subtitles:
        cmd += ['-i',str(Path(subtitles).resolve())]
    cmd += ['-map','0:v:0','-c:v','libx264','-pix_fmt','yuv420p','-crf','20']
    if audio:
        cmd += ['-map','1:a:0','-af','apad','-c:a','aac']
    if subtitles:
        cmd += ['-map',f'{2 if audio else 1}:s:0','-c:s','mov_text']
    cmd += ['-t',str(duration),'-movflags','+faststart',str(output)]
    output.parent.mkdir(parents=True,exist_ok=True)
    subprocess.run(cmd,check=True)


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('folder'); p.add_argument('output')
    p.add_argument('--fps',default='24'); p.add_argument('--audio'); p.add_argument('--subtitles')
    a = p.parse_args()
    assemble(a.folder,a.output,a.fps,a.audio,a.subtitles)
