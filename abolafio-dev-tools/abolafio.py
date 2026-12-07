#!/usr/bin/env python3
"""Herramientas de diagnóstico para builds Android, sin dependencias externas."""

import argparse
import json
import re
import shutil
import struct
import sys
import zipfile
from pathlib import Path


def catalog(root):
    repos = {}
    for name in ('GAME_UPSTREAMS.md', 'PROGRAMMING_RESOURCES.md'):
        path = root / name
        if not path.is_file():
            continue
        for owner, repo in re.findall(r'https://github\.com/([\w.-]+)/([\w.-]+)', path.read_text(encoding='utf-8')):
            repos.setdefault(f'{owner}/{repo}'.lower(), f'{owner}/{repo}')
    return {'total': len(repos), 'repositories': sorted(repos.values(), key=str.lower)}


def elf_alignment(data):
    """Return the minimum alignment of ELF loadable segments, or None."""
    if len(data) < 52 or data[:4] != b'\x7fELF' or data[5] not in (1, 2):
        return None
    prefix = '<' if data[5] == 1 else '>'
    try:
        if data[4] == 2:
            offset = struct.unpack_from(prefix + 'Q', data, 32)[0]
            size, count = struct.unpack_from(prefix + 'HH', data, 54)
            fmt, idx = 'IIQQQQQQ', 7
        elif data[4] == 1:
            offset = struct.unpack_from(prefix + 'I', data, 28)[0]
            size, count = struct.unpack_from(prefix + 'HH', data, 42)
            fmt, idx = 'IIIIIIII', 7
        else:
            return None
        if size < struct.calcsize(prefix + fmt) or offset + size * count > len(data):
            return None
        loads = []
        for i in range(count):
            fields = struct.unpack_from(prefix + fmt, data, offset + i * size)
            if fields[0] == 1:
                loads.append(fields[idx])
        return min(loads) if loads else None
    except struct.error:
        return None


def inspect_apk(path):
    result = {'file': str(path), 'bytes': path.stat().st_size, 'abi': [], 'libraries': [], 'warnings': []}
    with zipfile.ZipFile(path) as apk, path.open('rb') as raw:
        if 'AndroidManifest.xml' not in apk.namelist():
            result['warnings'].append('Falta AndroidManifest.xml')
        for entry in apk.infolist():
            parts = entry.filename.split('/')
            if len(parts) != 3 or parts[0] != 'lib' or not parts[2].endswith('.so'):
                continue
            abi = parts[1]
            result['abi'].append(abi)
            # Only inspect bounded-size libraries; avoid extracting archive contents.
            alignment = elf_alignment(apk.read(entry)) if entry.file_size <= 128 * 1024 * 1024 else None
            raw.seek(entry.header_offset)
            header = raw.read(30)
            if len(header) != 30 or header[:4] != b'PK\x03\x04':
                raise ValueError('Cabecera ZIP local incorrecta')
            name_len, extra_len = struct.unpack_from('<HH', header, 26)
            data_offset = entry.header_offset + 30 + name_len + extra_len
            stored = entry.compress_type == zipfile.ZIP_STORED
            item = {'path': entry.filename, 'elf_load_alignment': alignment, 'zip_stored': stored,
                    'zip_aligned_16k': data_offset % 16384 == 0 if stored else None}
            result['libraries'].append(item)
            if abi == 'arm64-v8a' and (alignment is None or alignment < 16384):
                result['warnings'].append(f'{entry.filename}: alineación ELF 16 KB no confirmada')
            if abi == 'arm64-v8a' and stored and not item['zip_aligned_16k']:
                result['warnings'].append(f'{entry.filename}: offset ZIP no alineado a 16 KB')
    result['abi'] = sorted(set(result['abi']))
    if result['abi'] and 'arm64-v8a' not in result['abi']:
        result['warnings'].append('No hay bibliotecas arm64-v8a')
    return result


def doctor():
    tools = ('java', 'gradle', 'cargo', 'rustc', 'sdkmanager', 'adb', 'apksigner', 'zipalign', 'cmake', 'ninja', 'git')
    return {name: shutil.which(name) for name in tools}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='command', required=True)
    sub.add_parser('doctor', help='Detectar herramientas instaladas')
    cat = sub.add_parser('catalog', help='Inventariar recursos sin duplicados')
    cat.add_argument('--root', type=Path, default=Path(__file__).resolve().parent.parent)
    apk = sub.add_parser('apk', help='Inspeccionar ABI y alineación de una APK')
    apk.add_argument('file', type=Path)
    apk.add_argument('--strict', action='store_true', help='Fallar si hay advertencias')
    args = parser.parse_args(argv)
    try:
        result = doctor() if args.command == 'doctor' else catalog(args.root) if args.command == 'catalog' else inspect_apk(args.file)
    except (OSError, ValueError, zipfile.BadZipFile) as exc:
        print(str(exc), file=sys.stderr)
        return 2
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 1 if args.command == 'apk' and args.strict and result['warnings'] else 0


if __name__ == '__main__':
    sys.exit(main())
