#!/usr/bin/env python3
"""Install verified browser models beside the server, or verify them offline.

Python >= 3.11. Run explicitly during setup, never from a request handler.
"""
import argparse
import hashlib
import json
import shutil
import tarfile
import tempfile
import urllib.error
import urllib.request
from pathlib import Path

from onnx_weights import separate

HERE = Path(__file__).resolve().parent
LOCK = json.loads((HERE / "device-models.json").read_text())
FILES = LOCK["files"]
LARGE = "models/Qwen3-1.7B-Split/"
BUNDLES = {
    "compact": ("ideas", "depth-cpu", "speech-tiny", "speech-base"),
    "standard": ("ideas", "depth-cpu", "depth-gpu", "speech-tiny", "speech-base", "speech-gpu",
                 "writer-cpu", "writer-gpu"),
    "full": tuple(LOCK["variants"]),
}


def valid(file, expected):
    size, digest = expected
    if not file.is_file() or file.is_symlink() or file.stat().st_size != size:
        return False
    with file.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest() == digest


def download(url, tmp, expected):
    print(f"Preparing {tmp.name} ({expected[0] / 1e6:.1f} MB)", flush=True)
    last = None
    for suffix in ("", "?download=true", ""):
        try:
            headers = {"User-Agent": "Hype-device-models/1"}
            request = urllib.request.Request(url + suffix, headers=headers)
            with urllib.request.urlopen(request, timeout=90) as response:
                if not response.url.startswith("https://"):
                    raise ValueError("Insecure redirect")
                with tmp.open("wb") as target:
                    while block := response.read(1024 * 1024):
                        if target.tell() + len(block) > expected[0]:
                            raise ValueError(f"Oversized download: {tmp.name}")
                        target.write(block)
            if valid(tmp, expected):
                return
            last = ValueError(f"Checksum mismatch: {tmp.name}")
        except (OSError, urllib.error.URLError) as error:
            last = error
    raise SystemExit(f"Download failed: {url} ({last})")


def install(tmp, folder, key):
    if not valid(tmp, FILES[key]):
        raise SystemExit(f"Invalid artifact: {key}")
    destination = folder / key
    destination.parent.mkdir(parents=True, exist_ok=True)
    if not destination.parent.resolve().is_relative_to(folder):
        raise SystemExit("Unexpected symlink in model directory")
    tmp.replace(destination)


def prepare_runtime(root, work):
    runtime = LOCK["runtime"]
    archive = work / "transformers.tgz"
    download(runtime["url"], archive, runtime["archive"])
    with tarfile.open(archive, "r:gz") as package:
        for key, member in runtime["members"].items():
            temp = work / Path(key).name
            with package.extractfile(member) as data, temp.open("wb") as file:
                shutil.copyfileobj(data, file)
            install(temp, root, key)


def prepare_model(root, work, key):
    _, folder, path = key.split("/", 2)
    repository, revision = LOCK["sources"][folder]
    base = f"https://huggingface.co/{repository}/resolve/{revision}/"
    temp = work / Path(key).name
    if key.startswith(LARGE) and path == "config.json":
        download(base + path, temp, LOCK["embedded"][path])
        config = json.loads(temp.read_text())
        external = config["transformers.js_config"]["use_external_data_format"]
        external["model_q4f16.onnx"] = True
        temp.write_bytes(json.dumps(config).encode())
    elif key.startswith(LARGE) and path.startswith("onnx/"):
        # ONNX Web cannot reliably decode the monolithic 1.4 GB protobuf.
        graph = path.removesuffix("_data")
        source, output = work / "embedded.onnx", work / Path(graph).name
        download(base + graph, source, LOCK["embedded"][graph])
        separate(source, output)
        source.unlink()
        install(work / (output.name + "_data"), root, LARGE + graph + "_data")
        install(output, root, LARGE + graph)
        return
    else:
        download(base + path, temp, FILES[key])
    install(temp, root, key)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Offline integrity check")
    parser.add_argument("--directory", type=Path, default=HERE.parent / ".hype-models")
    parser.add_argument("--bundle", choices=BUNDLES, default="full")
    args = parser.parse_args()
    root = args.directory.resolve()
    required = set(LOCK["runtime"]["members"])
    for variant in BUNDLES[args.bundle]:
        required.update(LOCK["variants"][variant])
    total = sum(FILES[key][0] for key in required)
    print(f"{args.bundle}: {len(required)} files, {total / 1e6:.0f} MB", flush=True)
    missing = [k for k in sorted(required) if not valid(root / k, FILES[k])]
    if missing and args.check:
        raise SystemExit("Missing or damaged:\n" + "\n".join(missing))
    if missing:
        root.mkdir(exist_ok=True, parents=True)
        with tempfile.TemporaryDirectory(dir=root) as scratch:
            work = Path(scratch)
            if any(k.startswith("engine/") for k in missing):
                prepare_runtime(root, work)
            for key in missing:
                if key.startswith("engine/"):
                    continue
                if key.endswith("_data") and valid(root / key, FILES[key]):
                    continue
                prepare_model(root, work, key)
    print(f"Verified {len(required)} artifacts in {root}")


if __name__ == "__main__":
    main()
