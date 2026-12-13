"""Validate a fresh numbered PNG sequence; no external Python dependencies."""
import argparse
import pathlib
import struct
import subprocess
import tempfile
import unittest


def validate(folder, count, width, height):
    if min(count, width, height) < 1:
        raise ValueError('positive count and dimensions required')
    folder = pathlib.Path(folder)
    actual = {p.name for p in folder.glob('*.png')}
    # The Blender rig smoke test uses a literal frame_ prefix.
    prefix = 'frame_' if any(name.startswith('frame_') for name in actual) else ''
    expected = {f'{prefix}{i:04d}.png' for i in range(1, count + 1)}
    if actual != expected:
        raise ValueError(f'missing={expected-actual}, extra={actual-expected}')
    for name in sorted(expected):
        with (folder / name).open('rb') as f:
            header = f.read(24)
        if len(header) != 24 or header[:16] != b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR' or struct.unpack('>II', header[16:]) != (width, height):
            raise ValueError(f'invalid PNG dimensions/header: {name}')
    subprocess.run(['ffmpeg', '-v', 'error', '-xerror', '-framerate', '24', '-start_number', '1', '-i', str(folder / f'{prefix}%04d.png'), '-f', 'null', '-'], check=True)


def render_and_validate(command, count, width, height):
    """Renderer command must contain {output}; fresh directory prevents stale frames."""
    if not any('{output}' in arg for arg in command):
        raise ValueError('missing {output} placeholder')
    with tempfile.TemporaryDirectory(prefix='avf-render-') as folder:
        subprocess.run([arg.replace('{output}', folder) for arg in command], check=True)
        validate(folder, count, width, height)


class Tests(unittest.TestCase):
    def test_valid_and_corrupt(self):
        with tempfile.TemporaryDirectory() as folder:
            p = pathlib.Path(folder)
            subprocess.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=32x32:r=24', '-frames:v', '2', '-threads', '1', str(p / '%04d.png')], check=True)
            validate(p, 2, 32, 32)
            with self.assertRaises(ValueError):
                validate(p, 3, 32, 32)
            with self.assertRaises(ValueError):
                validate(p, 2, 64, 32)
            (p / '0002.png').write_bytes((p / '0002.png').read_bytes()[:24])
            with self.assertRaises(subprocess.CalledProcessError):
                validate(p, 2, 32, 32)

    def test_blender_prefixed_frames(self):
        with tempfile.TemporaryDirectory() as folder:
            p = pathlib.Path(folder)
            subprocess.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'color=blue:s=32x32:r=24', '-frames:v', '2', '-threads', '1', str(p / 'frame_%04d.png')], check=True)
            validate(p, 2, 32, 32)
            (p / 'frame_0002.png').rename(p / '0002.png')
            with self.assertRaises(ValueError):
                validate(p, 2, 32, 32)

    def test_fresh_directory(self):
        import sys
        with self.assertRaises(ValueError):
            render_and_validate([sys.executable, '-c', 'pass', '{output}'], 1, 32, 32)


if __name__ == '__main__':
    unittest.main()
