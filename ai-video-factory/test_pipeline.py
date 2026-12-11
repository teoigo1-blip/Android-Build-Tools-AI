"""Run locally: python -m unittest test_pipeline. No network or paid CI."""
import unittest
import tempfile
import pathlib
import shutil
import json
import subprocess
from pipeline import render, stamp

class RendererTests(unittest.TestCase):
    def test_timestamp(self):
        self.assertEqual(stamp(61.125), "00:01:01,125")

    @unittest.skipUnless(all(shutil.which(x) for x in ("ffmpeg","ffprobe","espeak-ng")), "Local tools missing")
    def test_real_media(self):
        with tempfile.TemporaryDirectory() as tmp:
            for width,height in ((320,180),(180,320)):
                out=pathlib.Path(tmp)/f"{width}.mp4"
                render([{"title":"Prueba","narration":"Hola."}],out,width,height,3)
                data=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_streams","-show_format","-of","json",str(out)]))
                streams={s["codec_type"]:s for s in data["streams"]}
                self.assertEqual((streams["video"]["width"],streams["video"]["height"]),(width,height))
                self.assertEqual(streams["video"]["codec_name"],"h264")
                self.assertEqual(streams["audio"]["codec_name"],"aac")
                self.assertIn("subtitle",streams)
                self.assertAlmostEqual(float(data["format"]["duration"]),3,delta=.2)
                subprocess.run(["ffmpeg","-v","error","-xerror","-i",str(out),"-map","0:v","-map","0:a","-f","null","-"],check=True)

if __name__=="__main__":
    unittest.main()
