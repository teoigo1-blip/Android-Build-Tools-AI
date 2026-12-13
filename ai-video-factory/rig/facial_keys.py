"""Convert half-open viseme intervals to one-hot facial shape-key events."""
import unittest
CHANNELS = ('OPEN', 'WIDE', 'ROUND', 'CLOSED', 'TEETH')
def facial_keys(intervals, frame_offset=1):
    events = {0: 'REST'}
    previous = 0
    for start, end, pose in intervals:
        if not isinstance(start, int) or not isinstance(end, int) or not previous <= start < end:
            raise ValueError('Invalid frame interval')
        if pose not in (*CHANNELS, 'REST'):
            raise ValueError('Unknown pose')
        events[start] = pose
        events[end] = 'REST'
        previous = end
    return [(f + frame_offset, {c: float(c == p) for c in CHANNELS}) for f,p in sorted(events.items())]

def apply_blender(mesh, intervals, frame_offset=1):
    """Apply keys to an existing mesh with named shape keys; use a fresh action."""
    keys = mesh.data.shape_keys.key_blocks
    missing = [c for c in CHANNELS if c not in keys]
    if missing:
        raise ValueError('Missing shape keys: ' + ', '.join(missing))
    for frame, values in facial_keys(intervals, frame_offset):
        for channel, value in values.items():
            keys[channel].value = value
            keys[channel].keyframe_insert(data_path='value', frame=frame)

class Tests(unittest.TestCase):
    def test_adjacent(self):
        k = facial_keys([(0,3,'OPEN'),(3,6,'CLOSED')])
        self.assertEqual([f for f,v in k], [1,4,7])
        self.assertEqual(k[1][1]['CLOSED'], 1)
        self.assertEqual(sum(k[-1][1].values()), 0)
    def test_gap(self):
        k = facial_keys([(2,4,'ROUND'),(6,8,'WIDE')])
        self.assertEqual([f for f,v in k], [1,3,5,7,9])
        self.assertEqual(sum(k[2][1].values()),0)
    def test_invalid(self):
        with self.assertRaises(ValueError): facial_keys([(0,3,'OPEN'),(2,4,'WIDE')])
    def test_pipeline(self):
        from visemes import timeline
        k = facial_keys(timeline([(0,.1,'a'),(.1,.2,'m')]))
        self.assertEqual(k[0][1]['OPEN'],1)
        self.assertEqual(k[1][1]['CLOSED'],1)
if __name__ == '__main__': unittest.main()
