"""Restore the runtime from the private Drive Piper/Runtime folder.
Run on Linux x86_64 with Python 3.13 and existing numpy and other ONNX dependencies.
Usage: python piper_runtime_offline.py /path/to/Runtime
"""
import hashlib,json,pathlib,subprocess,sys,tempfile,shutil
def main():
    source=pathlib.Path(sys.argv[1])
    manifest=json.loads((source/"runtime_manifest.json").read_text())
    with tempfile.TemporaryDirectory() as d:
        files=[]
        for name, info in manifest.items():
            dest=pathlib.Path(d)/pathlib.Path(name).name
            with dest.open("wb") as out:
                for part in info["parts"]:
                    with (source/pathlib.Path(part).name).open("rb") as f:
                        shutil.copyfileobj(f,out)
            with dest.open("rb") as f:
                if hashlib.file_digest(f,"sha256").hexdigest()!=info["sha256"]:
                    raise ValueError("Invalid hash: "+name)
            files.append(str(dest))
        subprocess.run([sys.executable,"-m","pip","install","--no-index","--no-deps",*files],check=True)
    import piper,onnxruntime,pathvalidate
    print("Piper imported; ONNX Runtime",onnxruntime.__version__)
if __name__=="__main__": main()
