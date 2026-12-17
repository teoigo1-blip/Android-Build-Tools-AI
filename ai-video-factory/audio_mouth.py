"""Offline amplitude-driven mouth animation; not phoneme alignment."""
import math
import struct
import wave


def mouth_curve(path, fps=24):
    if not isinstance(fps, int) or fps <= 0:
        raise ValueError('fps must be a positive integer')
    with wave.open(str(path), 'rb') as wav:
        if wav.getsampwidth() != 2:
            raise ValueError('Expected 16-bit PCM WAV')
        rate, channels, total = wav.getframerate(), wav.getnchannels(), wav.getnframes()
        if fps > rate:
            raise ValueError('fps exceeds sample rate')
        values = []
        for i in range((total * fps + rate - 1) // rate):
            count = min(total, (i + 1) * rate // fps) - i * rate // fps
            data = wav.readframes(count)
            samples = [v[0] for v in struct.iter_unpack('<h', data)]
            rms = math.sqrt(sum(v*v for v in samples) / max(1, len(samples))) / 32768
            values.append((i + 1, min(1.0, max(0.0, (rms - .012) / .18))))
    return values + [(len(values) + 1, 0.0)]


def apply_mouth_curve(mouth, path, fps=24):
    curve = mouth_curve(path, fps)
    mouth.animation_data_clear()
    for frame, openness in curve:
        mouth.scale.z = .5 + 2 * openness
        mouth.keyframe_insert(data_path='scale', index=2, frame=frame)
    return curve[-1][0]
