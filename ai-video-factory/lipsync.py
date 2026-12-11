"""Offline amplitude-driven mouth animation; not phoneme alignment."""
import argparse, json, wave, math, array, sys

def analyze(path, fps=30):
    with wave.open(str(path),'rb') as w:
        if w.getsampwidth()!=2: raise ValueError('Expected PCM16 WAV')
        rate, channels, n = w.getframerate(), w.getnchannels(), w.getnframes()
        samples=array.array('h',w.readframes(n))
    if sys.byteorder!='little': samples.byteswap()
    levels=[]
    for i in range(math.ceil(n*fps/rate)):
        s=samples[(i*rate//fps)*channels:((i+1)*rate//fps)*channels]
        levels.append(math.sqrt(sum(x*x for x in s)/max(1,len(s))))
    peak=max(200,sorted(levels)[int(.95*(len(levels)-1))]) if levels else 200
    frames=[]; prev=0
    for i,v in enumerate(levels):
        target=min(1,max(0,(v-peak*.06)/(peak*.94)))
        prev=target*.75+prev*.25
        frames.append({'frame':i,'time':round(i/fps,6),'mouth_open':round(prev,4)})
    return {'fps':fps,'duration':n/rate,'method':'rms_envelope','frames':frames}

if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('wav'); p.add_argument('output'); p.add_argument('--fps',type=int,default=30); a=p.parse_args()
    if a.fps<=0: p.error('fps must be positive')
    with open(a.output,'w') as f: json.dump(analyze(a.wav,a.fps),f,indent=2)
