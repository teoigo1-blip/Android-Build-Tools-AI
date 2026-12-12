import argparse
import hashlib
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED


def backup(root, output):
    root, output = Path(root).resolve(), Path(output).resolve()
    if root in output.parents or not root.is_dir():
        raise ValueError('Output must be outside an existing source directory')
    excluded = {'.git', '.env', '.venv', '__pycache__', 'credentials', 'secrets', 'tokens'}
    files = [p for p in sorted(root.rglob('*')) if p.is_file() and not p.is_symlink() and not any(s.lower() in excluded or s.lower().startswith(('.env.', 'client_secret', 'token.')) or s.lower().endswith(('.pem', '.key', '.p12')) for s in p.relative_to(root).parts)]
    with ZipFile(output, 'x', ZIP_DEFLATED) as z:
        for p in files:
            z.write(p, p.relative_to(root).as_posix())
    with ZipFile(output) as z:
        if z.testzip() is not None:
            raise RuntimeError('Corrupt archive')
        for p in files:
            if hashlib.sha256(z.read(p.relative_to(root).as_posix())).digest() != hashlib.sha256(p.read_bytes()).digest():
                raise RuntimeError('Content mismatch')
    return len(files)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source')
    parser.add_argument('output')
    args = parser.parse_args()
    print(backup(args.source, args.output), 'files verified')
