import struct
import tempfile
import unittest
import zipfile
from pathlib import Path

from abolafio import catalog, elf_alignment, inspect_apk


def elf64(alignment):
    data = bytearray(120)
    data[:6] = b'\x7fELF\x02\x01'
    struct.pack_into('<Q', data, 32, 64)
    struct.pack_into('<HH', data, 54, 56, 1)
    struct.pack_into('<IIQQQQQQ', data, 64, 1, 0, 0, 0, 0, 0, 0, alignment)
    return data


class ToolsTests(unittest.TestCase):
    def test_alignment(self):
        self.assertEqual(elf_alignment(elf64(16384)), 16384)
        self.assertEqual(elf_alignment(elf64(4096)), 4096)
        self.assertIsNone(elf_alignment(b'bad'))

    def test_catalog(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)
            (path / 'GAME_UPSTREAMS.md').write_text('https://github.com/Test/Tool')
            (path / 'PROGRAMMING_RESOURCES.md').write_text('https://github.com/test/tool https://github.com/A/B')
            self.assertEqual(catalog(path)['total'], 2)

    def test_apk(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'fixture.apk'
            with zipfile.ZipFile(path, 'w', compression=zipfile.ZIP_DEFLATED) as z:
                z.writestr('AndroidManifest.xml', b'test fixture')
                z.writestr('lib/arm64-v8a/libtest.so', elf64(4096))
            result = inspect_apk(path)
            self.assertEqual(result['abi'], ['arm64-v8a'])
            self.assertEqual(result['libraries'][0]['elf_load_alignment'], 4096)
            self.assertTrue(result['warnings'])

    def test_pure_java(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'fixture.apk'
            with zipfile.ZipFile(path, 'w') as z:
                z.writestr('AndroidManifest.xml', b'test fixture')
            self.assertEqual(inspect_apk(path)['warnings'], [])


if __name__ == '__main__':
    unittest.main()
