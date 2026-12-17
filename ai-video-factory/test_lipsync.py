"""Offline regression tests for the actual Rhubarb-to-mouth interface."""
import unittest
from rhubarb_adapter import frame_cues
from mouth_poses import pose_keys, apply, POSES

class FakeMouth:
    def __init__(self):
        self.keys = []
        self.cleared = False
    def animation_data_clear(self):
        self.cleared = True
    def keyframe_insert(self, data_path, frame):
        assert data_path == "scale"
        self.keys.append((frame, self.scale))

class LipSyncTests(unittest.TestCase):
    def test_gap_and_rest(self):
        data = {"metadata":{"duration":1}, "mouthCues":[
            {"start":0.25,"end":0.5,"value":"D"},
            {"start":0.75,"end":1,"value":"F"}]}
        cues = frame_cues(data, 4)
        self.assertEqual(cues, [(1,"X"),(2,"D"),(3,"X"),(4,"F"),(5,"X")])
        mouth = FakeMouth()
        self.assertEqual(apply(mouth,cues),5)
        self.assertTrue(mouth.cleared)
        self.assertEqual(mouth.keys,pose_keys(cues))
    def test_silence(self):
        self.assertEqual(frame_cues({"metadata":{"duration":0},"mouthCues":[]}),[(1,"X")])
    def test_overlap(self):
        with self.assertRaises(ValueError):
            frame_cues({"metadata":{"duration":1},"mouthCues":[
                {"start":0,"end":0.8,"value":"A"},
                {"start":0.5,"end":1,"value":"B"}]})
    def test_all_shapes(self):
        cues = [(i+1,s) for i,s in enumerate("ABCDEFGHX")]
        self.assertEqual(len(set(scale for _,scale in pose_keys(cues))),9)
    def test_invalid_fps(self):
        with self.assertRaises(ValueError):
            frame_cues({"metadata":{"duration":1},"mouthCues":[]},0)

if __name__ == "__main__":
    unittest.main()
