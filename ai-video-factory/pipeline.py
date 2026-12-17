"""Offline renderer. Requires Python 3, ffmpeg, ffprobe and espeak-ng.
No network, paid services or third-party media. Input JSON: list of 5 scenes,
each with title and narration (Spanish). Output is a pilot, not publish-ready.
"""
import argparse, json, pathlib, subprocess, tempfile, wave, math, textwrap

def run(*args):
    subprocess.run([str(x) for x in args], check=True)

def stamp(s):
    ms=round(s*1000)
    return f"{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02},{ms%1000:03}"

def render(scenes, out, width, height, seconds, voice=None):
    out=pathlib.Path(out).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        d=pathlib.Path(tmp)
        segments=[]
        subtitles=[]
        cue=0
        for i, scene in enumerate(scenes):
            audio=d/f"{i}.wav"
            # Measure each caption directly from its synthesized audio.
            chunks=textwrap.wrap(scene["narration"], width=64, break_long_words=False, break_on_hyphens=False)
            if not chunks:
                raise ValueError("Empty narration")
            timings=[]
            duration=0.0
            with wave.open(str(audio),"wb") as merged:
                for j, chunk in enumerate(chunks):
                    part=d/f"{i}-{j}.wav"
                    if voice is None:
                        run("espeak-ng","-v","es","-s","150","-w",part,chunk)
                    else:
                        from piper_tools import speak
                        speak(voice, part, chunk)
                    with wave.open(str(part),"rb") as w:
                        if j==0:
                            merged.setparams(w.getparams())
                        elif (w.getnchannels(),w.getsampwidth(),w.getframerate()) != (merged.getnchannels(),merged.getsampwidth(),merged.getframerate()):
                            raise ValueError("Inconsistent narration audio format")
                        length=w.getnframes()/w.getframerate()
                        merged.writeframes(w.readframes(w.getnframes()))
                    timings.append((duration,duration+length,chunk))
                    duration+=length
            if duration>seconds:
                raise ValueError(f"Scene {i+1} narration exceeds allotted time")
            title=d/f"{i}.txt"
            title.write_text(scene["title"],encoding="utf-8")
            # Original abstract animated background, no external assets.
            color=["0x132840","0x243b30","0x34264a","0x483021","0x193747"][i%5]
            vf=f"drawbox=x='mod(t*70,{width})':y=0:w={width//5}:h=ih:color=white@0.12:t=fill,drawtext=textfile={title}:expansion=none:fontcolor=white:fontsize={width//25}:x=(w-tw)/2:y=(h-th)/2"
            segment=d/f"{i}.mp4"
            run("ffmpeg","-v","error","-y","-f","lavfi","-i",f"color=c={color}:s={width}x{height}:r=24","-i",audio,"-vf",vf,"-af","apad","-t",seconds,"-c:v","libx264","-preset","veryfast","-crf","20","-pix_fmt","yuv420p","-c:a","aac","-ar","48000","-ac","2",segment)
            segments.append(segment)
            for start,end,chunk in timings:
                cue+=1
                subtitles.append(f"{cue}\n{stamp(i*seconds+start)} --> {stamp(i*seconds+end)}\n{chunk}\n")
        listing=d/"concat.txt"
        listing.write_text("".join(f"file '{p.name}'\n" for p in segments))
        srt=out.with_suffix(".srt")
        srt.write_text("\n".join(subtitles),encoding="utf-8")
        run("ffmpeg","-v","error","-y","-f","concat","-safe","0","-i",listing,"-i",srt,"-map","0:v","-map","0:a","-map","1:s","-c:v","copy","-c:a","copy","-c:s","mov_text","-movflags","+faststart",out)
        run("ffprobe","-v","error","-show_entries","format=duration:stream=codec_type,width,height","-of","json",out)

def main():
    p=argparse.ArgumentParser()
    p.add_argument("script",type=pathlib.Path)
    p.add_argument("output",type=pathlib.Path)
    p.add_argument("--execute-local",action="store_true",required=True)
    p.add_argument("--voice", choices=("javier", "alisia"), help="Use verified local Piper model; omit for eSpeak test audio")
    a=p.parse_args()
    scenes=json.loads(a.script.read_text(encoding="utf-8"))
    if len(scenes)!=5 or any(not isinstance(s.get(k),str) or not s[k].strip() for s in scenes for k in ("title","narration")):
        raise ValueError("Exactly five scenes with title and narration required")
    render(scenes,a.output/"pilot.mp4",1920,1080,60,a.voice)
    render(scenes[:2],a.output/"vertical-1.mp4",1080,1920,35,a.voice)
    render(scenes[2:],a.output/"vertical-2.mp4",1080,1920,35,a.voice)

if __name__=="__main__":
    main()
