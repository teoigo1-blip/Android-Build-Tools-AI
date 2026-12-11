from pathlib import Path
from urllib.request import urlretrieve
for name,q in [('davefx','medium'),('sharvard','medium'),('carlfm','x_low')]:
    p=Path('voices')/name
    p.mkdir(parents=True,exist_ok=True)
    for f in (f'es_ES-{name}-{q}.onnx',f'es_ES-{name}-{q}.onnx.json','MODEL_CARD'):
        dest=p/f
        if not dest.exists():
            tmp=p/(f+'.part')
            urlretrieve(f'https://huggingface.co/rhasspy/piper-voices/resolve/main/es/es_ES/{name}/{q}/{f}',tmp)
            tmp.replace(dest)
