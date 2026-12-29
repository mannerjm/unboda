"""Fail-closed local encrypted review transfer; never upload plaintext."""
import hashlib
import json
import pathlib
import subprocess
import sys
import tarfile
import tempfile

import cv2
import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent
CERT = ROOT / "review-transport-public.crt"
FINGERPRINT = "35:59:A5:65:FD:77:03:7A:19:A8:B1:7B:0E:1A:45:F4:40:65:ED:63:53:38:6A:5E:5C:97:B1:48:C1:AA:30:27"
NAMES = ("hook-motion.mp4", "hook.wav", "hook-first-frame.png", "full-narration.wav", "captions.srt", "review-manifest.json")
MAX = 5_000_000

def require(ok, message):
    if not ok:
        raise RuntimeError(message)

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def run(*args):
    return subprocess.check_output(args, stderr=subprocess.STDOUT)

def first_frame(video, target):
    # OpenCV decodes the MP4; Pillow encodes the PNG. No system FFmpeg PNG encoder needed.
    capture = cv2.VideoCapture(str(video), cv2.CAP_FFMPEG)
    try:
        require(capture.isOpened(), "MP4_OPEN_FAILED")
        ok, frame = capture.read()
        require(ok and frame is not None and frame.ndim == 3 and frame.shape[2] == 3, "FIRST_FRAME_DECODE_FAILED")
    finally:
        capture.release()
    Image.fromarray(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)).save(target, format="PNG")
    with Image.open(target) as image:
        require(image.size == (frame.shape[1], frame.shape[0]), "FIRST_FRAME_SIZE_MISMATCH")
        image.verify()

def export(source, dest, *, synthetic=False):
    fingerprint = run("openssl", "x509", "-in", str(CERT), "-noout", "-fingerprint", "-sha256").decode().strip().split("=", 1)[1]
    require(fingerprint == FINGERPRINT, "CERTIFICATE_MISMATCH")
    run("openssl", "x509", "-in", str(CERT), "-checkend", "3600", "-noout")
    first_frame(source / NAMES[0], source / NAMES[2])
    for name in NAMES:
        p = source / name
        require(p.is_file() and not p.is_symlink() and 0 < p.stat().st_size < MAX, "INVALID_MEMBER:" + name)
    if not synthetic:
        manifest = json.loads((source / NAMES[-1]).read_text(encoding="utf-8"))
        require(manifest["episodeId"] == "teacher-v1-01" and all(manifest[k] is False for k in ("fullVideoRendered", "humanReview", "commercialApproval", "publishAllowed")), "INVALID_REVIEW_MANIFEST")
        manifest["fileSha256"] = {n: sha(source / n) for n in NAMES[:-1]}
        (source / NAMES[-1]).write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    archive = source / "review.tar.gz"
    with tarfile.open(archive, "w:gz") as tar:
        for name in NAMES:
            tar.add(source / name, arcname=name, recursive=False)
    require(0 < archive.stat().st_size < MAX, "ARCHIVE_SIZE_LIMIT")
    with tarfile.open(archive, "r:gz") as tar:
        require(tuple(tar.getnames()) == NAMES, "ARCHIVE_MEMBERS_MISMATCH")
    dest.mkdir(mode=0o700, parents=True, exist_ok=True)
    require(not list(dest.iterdir()), "TRANSPORT_DIRECTORY_NOT_EMPTY")
    output = dest / "geumun-review.cms"
    run("openssl", "cms", "-encrypt", "-binary", "-aes-256-gcm", "-in", str(archive), "-outform", "DER", "-out", str(output), str(CERT))
    require(0 < output.stat().st_size < MAX + 50_000, "CIPHERTEXT_SIZE_LIMIT")
    print(json.dumps({"stage": "EXPORT_PREFLIGHT" if synthetic else "ENCRYPTED_REVIEW_ONLY_READY", "ciphertextBytes": output.stat().st_size, "ciphertextSha256": sha(output), "synthetic": synthetic, "publishAllowed": False}), flush=True)

def self_test():
    # Actual video decoding, PNG encoding, tar and CMS encryption on the same runner;
    # this is not a talking-head result and no test files are uploaded.
    with tempfile.TemporaryDirectory(prefix="export-preflight-") as tmp:
        source = pathlib.Path(tmp) / "source"
        source.mkdir()
        path = source / NAMES[0]
        writer = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"mp4v"), 25, (128, 258))
        require(writer.isOpened(), "SYNTHETIC_MP4_WRITER_UNAVAILABLE")
        try:
            for i in range(3):
                frame = np.full((258, 128, 3), i * 60, dtype=np.uint8)
                writer.write(frame)
        finally:
            writer.release()
        for name in (NAMES[1], NAMES[3], NAMES[4], NAMES[5]):
            (source / name).write_bytes(b"TEST FIXTURE ONLY")
        export(source, pathlib.Path(tmp) / "ciphertext", synthetic=True)

if __name__ == "__main__":
    import os
    os.umask(0o077)
    if sys.argv[1:] == ["--self-test"]:
        self_test()
    elif len(sys.argv) == 3:
        export(pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]))
    else:
        raise SystemExit("Usage: review-export.py --self-test | SOURCE DEST")
