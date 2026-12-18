"""Convert Piper phoneme/sample alignments to frame-indexed mouth poses."""
from bisect import bisect_right
from fractions import Fraction


def pose(phoneme):
    p = phoneme.strip().lower()
    if not p or p in {'_', '^', '$', '.', ',', '!', '?', 'ˈ', 'ˌ', 'ː'}:
        return 'REST'
    if p[0] in 'bmp':
        return 'CLOSED'
    if p[0] in 'fv':
        return 'FV'
    if p[0] in 'ouɔʊw':
        return 'ROUND'
    if p[0] in 'ieɛɪj':
        return 'WIDE'
    if p[0] in 'aɑæɐ':
        return 'OPEN'
    return 'MID'


def timeline(alignments, sample_rate, fps, audio_samples):
    """Alignments are (phoneme, sample_count); frame 1 starts at time zero."""
    fps = Fraction(str(fps))
    if sample_rate <= 0 or fps <= 0 or audio_samples <= 0:
        raise ValueError('Invalid audio or frame rate')
    ends, poses = [], []
    total = 0
    for phoneme, count in alignments:
        if not isinstance(count, int) or count < 0:
            raise ValueError('Invalid alignment sample count')
        if count:
            total += count
            ends.append(total)
            poses.append(pose(phoneme))
    if total != audio_samples:
        raise ValueError('Alignment does not match WAV length')
    duration_frames = Fraction(audio_samples, sample_rate) * fps
    n = -(-duration_frames.numerator // duration_frames.denominator)
    result = []
    for i in range(n):
        sample = min(audio_samples - 1, int(Fraction(2*i+1, 2)*sample_rate/fps))
        result.append((i+1, poses[bisect_right(ends, sample)]))
    return result


def from_piper(alignments, sample_rate, fps, audio_samples):
    if alignments is None:
        raise ValueError('Piper alignment unavailable')
    return timeline(((a.phoneme, int(a.num_samples)) for a in alignments), sample_rate, fps, audio_samples)
