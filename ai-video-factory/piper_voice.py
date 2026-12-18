"""Offline Piper CLI adapter; model rights must be reviewed before publication."""
import argparse
import shutil
import subprocess
import tempfile
import wave
from pathlib import Path


def synthesize(text, model, output, executable='piper'):
    model, output = Path(model).resolve(), Path(output).resolve()
    if not text.strip():
        raise ValueError('Empty narration')
    if model.suffix != '.onnx' or not model.is_file() or not Path(str(model)+'.json').is_file():
        raise ValueError('Local ONNX model and JSON configuration required')
    if output.suffix.lower() != '.wav' or output.exists():
        raise ValueError('Expected new WAV output')
    cli = shutil.which(executable)
    if not cli:
        raise RuntimeError('Piper CLI not installed')
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        wav = Path(tmp)/'voice.wav'
        source = Path(tmp)/'text.txt'
        source.write_text(text, encoding='utf-8')
        subprocess.run([cli, '-m', str(model), '-f', str(wav), '--input-file', str(source)], check=True, timeout=600)
        with wave.open(str(wav), 'rb') as audio:
            if not audio.getnframes():
                raise ValueError('Empty WAV')
            duration = audio.getnframes()/audio.getframerate()
        with output.open('xb') as target, wav.open('rb') as original:
            shutil.copyfileobj(original, target)
    return duration


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('text_file', type=Path)
    p.add_argument('model')
    p.add_argument('output')
    p.add_argument('--executable', default='piper')
    a = p.parse_args()
    print(synthesize(a.text_file.read_text(encoding='utf-8-sig'), a.model, a.output, a.executable))
