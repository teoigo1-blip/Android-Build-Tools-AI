"""Piper tools for Chef Javier and Alisia (Python 3.12 recommended).
Install: python3 -m venv .venv-piper
         .venv-piper/bin/python piper_tools.py install
Restore: .venv-piper/bin/python piper_tools.py restore /path/to/ZIP-or-parts
Test:    .venv-piper/bin/python piper_tools.py test
Speak:   .venv-piper/bin/python piper_tools.py speak alisia salida.wav "Hola Javier"
The private Google Drive backup is in AI Video Factory – Chef Manolo/Piper.
No automatic fallback to robotic speech. No downloads during synthesis.
"""
import argparse, hashlib, json, pathlib, shutil, subprocess, sys, tempfile, wave, zipfile

ROOT = pathlib.Path(__file__).resolve().parent
MODELS = ROOT / "voices"
VOICES = {"javier": ("es_ES-davefx-medium", None), "alisia": ("es_ES-sharvard-medium", 1)}
HASHES = {
    "es_ES-davefx-medium.onnx": "d2c9224e122321aac3c33343957fff4d0f465226cb74c66b0f520ca3f8c0dd07",
    "es_ES-sharvard-medium.onnx": "234dc4cf0fdb53ccb76b9b2c4d7ef1330364762674c1b78c1b62d8608c528a54",
    "es_ES-davefx-medium.onnx.json": "e0999a845894412e77a8a29a36e90eff94e074ea020f99772ce6410b17f8032d",
    "es_ES-sharvard-medium.onnx.json": "c3d92a576c2fb5ac5120c9feeb6dd09e6577a564e20c75b91981ee1ceb441a90",
}

def verify(path, expected):
    with path.open("rb") as f:
        actual = hashlib.file_digest(f, "sha256").hexdigest()
    if actual != expected:
        raise ValueError(f"SHA256 incorrecto: {path}")

def restore(source):
    source = pathlib.Path(source)
    with tempfile.TemporaryDirectory() as tmp:
        tmp = pathlib.Path(tmp)
        if source.is_dir():
            parts = [source / f"Piper.zip.part{i:02}" for i in range(1,19)]
            archive = tmp / "restored.zip"
            with archive.open("wb") as out:
                for part in parts:
                    with part.open("rb") as f:
                        shutil.copyfileobj(f, out)
        else:
            archive = source
        with zipfile.ZipFile(archive) as z:
            for name, digest in HASHES.items():
                with z.open(name) as src, (tmp/name).open("wb") as dst:
                    shutil.copyfileobj(src, dst)
                verify(tmp/name, digest)
        MODELS.mkdir(exist_ok=True)
        for name in HASHES:
            target = MODELS/name
            if target.exists():
                verify(target, HASHES[name])
            else:
                shutil.copyfile(tmp/name, target)
    print("Cuatro archivos de voz verificados")

def speak(who, output, text):
    from piper import PiperVoice, SynthesisConfig
    stem, speaker = VOICES[who]
    model = MODELS / (stem + ".onnx")
    config = MODELS / (stem + ".onnx.json")
    verify(model, HASHES[model.name])
    verify(config, HASHES[config.name])
    cfg = json.loads(config.read_text(encoding="utf-8"))
    if who == "alisia" and cfg["speaker_id_map"]["F"] != speaker:
        raise ValueError("Identificador de voz femenina incorrecto")
    voice = PiperVoice.load(model, config_path=config, use_cuda=False)
    output = pathlib.Path(output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(output), "wb") as wav:
        voice.synthesize_wav(text, wav, syn_config=SynthesisConfig(speaker_id=speaker))
    with wave.open(str(output), "rb") as wav:
        if wav.getnframes() == 0 or wav.getframerate() != cfg["audio"]["sample_rate"]:
            raise RuntimeError("Audio invalido")
        return wav.getnframes()/wav.getframerate()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    sub.add_parser("install")
    restore_p = sub.add_parser("restore")
    restore_p.add_argument("source")
    sub.add_parser("test")
    speech = sub.add_parser("speak")
    speech.add_argument("who", choices=VOICES)
    speech.add_argument("output")
    speech.add_argument("text")
    args = parser.parse_args()
    if args.action == "install":
        if sys.prefix == sys.base_prefix:
            raise SystemExit("Crea primero un entorno virtual (venv).")
        subprocess.run([sys.executable, "-m", "pip", "install", "piper-tts==1.9.1"], check=True)
    elif args.action == "restore":
        restore(args.source)
    elif args.action == "test":
        for who, text in [("javier", "Hola, soy Javier. Hoy preparamos gazpacho andaluz."), ("alisia", "Hola Javier. Estos son los ingredientes para seis personas.")]:
            print(who, speak(who, ROOT/"piper-test"/(who+".wav"), text), "segundos")
    else:
        print(speak(args.who,args.output,args.text),"segundos")
if __name__ == "__main__":
    main()
