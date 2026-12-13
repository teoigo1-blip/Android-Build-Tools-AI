"""Offline timing primitives; no external dependencies."""
import unittest

POSES = dict.fromkeys("aeiou", "")
POSES.update(a="OPEN", e="WIDE", i="WIDE", o="ROUND", u="ROUND")
POSES.update({c:"CLOSED" for c in "bmp"})
POSES.update({c:"TEETH" for c in "fv"})

def timeline(phonemes, fps=30):
    """Convert (start_seconds, end_seconds, phoneme) to frame intervals.
    Input must be aligned externally; this is not a speech aligner.
    """
    if fps <= 0:
        raise ValueError("fps")
    result = []
    previous = 0
    for start, end, phoneme in phonemes:
        if not 0 <= previous <= start < end:
            raise ValueError("invalid or overlapping interval")
        a, b = round(start*fps), round(end*fps)
        if b > a:
            result.append((a,b,POSES.get(phoneme.lower(),"REST")))
        previous = end
    return result

class Tests(unittest.TestCase):
    def test_vowels(self):
        self.assertEqual(timeline([(0,.1,"a"),(.1,.2,"m")]),[(0,3,"OPEN"),(3,6,"CLOSED")])
    def test_overlap(self):
        with self.assertRaises(ValueError):
            timeline([(0,.2,"a"),(.1,.3,"o")])
    def test_unknown(self):
        self.assertEqual(timeline([(0,.1,"?")]),[(0,3,"REST")])

if __name__ == "__main__":
    unittest.main()
