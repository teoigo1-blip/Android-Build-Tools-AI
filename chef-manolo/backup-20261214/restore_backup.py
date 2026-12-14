"""Import the conversation backup into an authenticated local clone.
Usage: python3 restore_backup.py /path/to/chef_manolo_respaldo_sin_videos.zip /path/to/Android-Build-Tools-AI
Requires GitHub CLI authenticated with repository access. Does not publish video.
"""
import argparse, hashlib, json, pathlib, subprocess, zipfile
def run(*args, cwd=None):
    return subprocess.check_output(args,cwd=cwd,text=True).strip()
def main():
    p=argparse.ArgumentParser()
    p.add_argument("archive",type=pathlib.Path)
    p.add_argument("repository",type=pathlib.Path)
    a=p.parse_args()
    repo=a.repository.resolve()
    name="teoigo1-blip/Android-Build-Tools-AI"
    meta=json.loads(run("gh","repo","view",name,"--json","visibility,nameWithOwner"))
    if meta["visibility"]!="PRIVATE" or meta["nameWithOwner"]!=name:
        raise SystemExit("Private repository not verified")
    remote=run("git","remote","get-url","origin",cwd=repo)
    if remote not in ("https://github.com/"+name+".git","https://github.com/"+name,"git@github.com:"+name+".git","git@github.com:"+name):
        raise SystemExit("Wrong repository origin")
    if run("git","status","--porcelain",cwd=repo):
        raise SystemExit("Use a clean checkout")
    if run("git","branch","--show-current",cwd=repo)!="main":
        raise SystemExit("Use the main branch")
    dest=repo/"chef-manolo"/"backup-20261214"/"resources"
    if dest.exists():
        raise SystemExit("Destination already exists; refusing overwrite")
    if hashlib.file_digest(a.archive.open("rb"),"sha256").hexdigest()!="3252a257387ec4f273e09161ed8a6ffc2f1a9035c0981324b0ee307b18fed42e":
        raise SystemExit("Archive hash mismatch")
    with zipfile.ZipFile(a.archive) as z:
        manifest=json.loads(z.read("MANIFEST.json"))
        for n,m in manifest["entries"].items():
            q=pathlib.PurePosixPath(n)
            if q.is_absolute() or ".." in q.parts or q.suffix.lower() not in {".png",".jpg",".jpeg",".webp",".py",".json",".md",".txt",".glb",".blend",".sh",".yaml",".yml",".svg",".html",".toml",".ini",".csv",".srt",".wav",".onnx",".pdf"}:
                raise SystemExit("Unsafe or excluded file: "+n)
            b=z.read(n)
            if len(b)!=m["bytes"] or hashlib.sha256(b).hexdigest()!=m["sha256"]:
                raise SystemExit("Invalid file: "+n)
        for n in list(manifest["entries"])+["MANIFEST.json"]:
            f=dest/n
            f.parent.mkdir(parents=True,exist_ok=True)
            f.write_bytes(z.read(n))
    path=str(dest.relative_to(repo))
    subprocess.run(["git","add","--",path],cwd=repo,check=True)
    subprocess.run(["git","commit","-m","Restore Chef Manolo resources without videos","--",path],cwd=repo,check=True)
    subprocess.run(["git","push","origin","main"],cwd=repo,check=True)
    print("Upload complete:",run("git","rev-parse","HEAD",cwd=repo))
if __name__=="__main__":main()
