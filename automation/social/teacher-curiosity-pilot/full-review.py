"""One full-length, high-resolution teacher review. No public media or publishing."""
import hashlib
import json
import math
import os
import pathlib
import re
import subprocess
import sys
import tarfile
import tempfile
import time
import wave

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent
SOURCE = ROOT / "review-assets/geumun-video-candidate.png"
SOURCE_SHA = "1b09df8e84f98e34c24f3fc41a9cec2854f21a5fa59be623a51c684bfd57a116"
CERT = ROOT / "review-transport-public.crt"
FINGERPRINT = "35:59:A5:65:FD:77:03:7A:19:A8:B1:7B:0E:1A:45:F4:40:65:ED:63:53:38:6A:5E:5C:97:B1:48:C1:AA:30:27"
LIB = json.loads((ROOT / "library.json").read_text())
E = LIB["episodes"][0]
assert E["id"] == "teacher-v1-01" and LIB["automatedPublicationAllowed"] is False
from editorial_review_plan import review_plan
PLAN = review_plan(ROOT)
if PLAN is not None:
    E = dict(zip(("hook","answer","example","cta"), PLAN["narration"]), id=PLAN["id"])
EXPECTED = [p for group in PLAN["captionPhrases"] for p in group] if PLAN else [E[k] for k in ("hook","answer","example","cta")]
RECURRING = bool(PLAN and PLAN.get("kind") == "RECURRING_PRIVATE_V3")
EXPANSION_FULL = bool(PLAN and PLAN.get("kind") == "EXPANSION_PRIVATE_V3")
ADDITIONAL = bool(PLAN and (RECURRING or EXPANSION_FULL or PLAN["id"] in ("teacher-v3-02","teacher-v3-03","teacher-v3-04")))
V3 = bool(PLAN and (RECURRING or EXPANSION_FULL or PLAN["id"] in ("teacher-v3-01","teacher-v3-02","teacher-v3-03","teacher-v3-04")))
SOURCE_TYPE = "generated resemblance candidate; not original restored"
if ADDITIONAL:
    SOURCE = ROOT / PLAN["reviewPortrait"]["path"]
    SOURCE_SHA = PLAN["reviewPortrait"]["sha256"]
    SOURCE_TYPE = PLAN["reviewPortrait"]["sourceKind"] + "; exact private test source; visual and commercial review pending"
W, H = 1080, 1920
CAP = 45_000_000
NAMES = ("geumun-full-review.mp4", "geumun-thumbnail.png", "full-narration.wav", "captions.srt", "full-review-manifest.json")

def require(ok, label):
    if not ok:
        raise RuntimeError(label)

def sha(p):
    h = hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()

def cmd(*args):
    return subprocess.check_output(args, stderr=subprocess.STDOUT)

def log(stage, **fields):
    print(json.dumps({"stage": stage, **fields}, ensure_ascii=False), flush=True)

def probe(p):
    meta = json.loads(cmd("ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(p)))
    video = next(s for s in meta["streams"] if s["codec_type"] == "video")
    audio = next((s for s in meta["streams"] if s["codec_type"] == "audio"), None)
    return video, audio, float(meta["format"]["duration"])

def wav_seconds(p):
    with wave.open(str(p)) as w:
        return w.getnframes() / w.getframerate()

def font(size):
    match = cmd("fc-match", "-f", "%{file} %{index}", "Noto Sans CJK KR:style=Bold").decode().rsplit(" ", 1)
    f = ImageFont.truetype(match[0], size, index=int(match[1]))
    require("CJK KR" in f.getname()[0], "KOREAN_FONT_NOT_FOUND")
    return f

def wrap(text, f, limit):
    lines = []
    for word in text.split():
        require(f.getlength(word) <= limit, "CAPTION_WORD_TOO_WIDE")
        if lines and f.getlength(lines[-1] + " " + word) <= limit:
            lines[-1] += " " + word
        else:
            lines.append(word)
    return lines

def subtitle_patch(text, *, title=False):
    if V3:
        require(text in EXPECTED,"V3_UNAPPROVED_CAPTION")
        # Keep the right-hand social UI and lower controls clear.
        f=font(94 if title else 82)
        lines=wrap(text,f,820)
        require(1<=len(lines)<=2,"V3_CAPTION_LAYOUT")
        lh=115 if title else 104
        height=32+lh*len(lines)
        img=Image.new("RGBA",(900,height),(0,0,0,0))
        d=ImageDraw.Draw(img)
        pattern="("+"|".join(re.escape(s) for s in sorted(PLAN["emphasis"],key=len,reverse=True))+")"
        for i,line in enumerate(lines):
            pieces=[s for s in re.split(pattern,line) if s]
            widths=[f.getlength(s) for s in pieces]
            x=(900-sum(widths))/2
            for piece,width in zip(pieces,widths):
                d.text((round(x),16+i*lh),piece,font=f,fill=(255,220,72,255) if piece in PLAN["emphasis"] else (255,255,255,255),stroke_width=7,stroke_fill=(15,15,15,255),anchor="lt")
                x+=width
        return (36,1430-height,np.asarray(img).copy())
    if PLAN:
        require(text in EXPECTED,"V2_UNAPPROVED_CAPTION")
        f=font(68 if title else 64)
        lines=wrap(text,f,880)
        require(1<=len(lines)<=2,"V2_CAPTION_LAYOUT")
        height=28+88*len(lines)
        img=Image.new("RGBA",(960,height),(0,0,0,0))
        d=ImageDraw.Draw(img)
        for i,line in enumerate(lines):
            d.text((480,14+i*88),line,font=f,fill=(255,255,255,255),stroke_width=5,stroke_fill=(17,17,17,255),anchor="mt")
        return (42,1450-height,np.asarray(img).copy())
    f = font(70 if title else 54)
    lines = wrap(text, f, 900)
    if len(lines) > 3 and not title:
        f = font(48)
        lines = wrap(text, f, 900)
    require(0 < len(lines) <= 4, "CAPTION_TOO_MANY_LINES")
    lh = 93 if title else 74
    height = 56 + lh * len(lines)
    img = Image.new("RGBA", (976, height), (0,0,0,0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((0,0,975,height-1), radius=28, fill=(28,18,27,224))
    d.rounded_rectangle((32,19,100,24),radius=3,fill=(220,181,112,255))
    for i, line in enumerate(lines):
        d.text((488, 32 + i * lh), line, font=f, fill=(255,247,229,255), anchor="mt", stroke_width=0)
    return (52, 1590-height, np.asarray(img).copy())

def brand_patch():
    if PLAN:
        img=Image.new("RGBA",(230,56),(0,0,0,0))
        d=ImageDraw.Draw(img)
        d.rounded_rectangle((0,0,229,55),radius=12,fill=(0,0,0,150))
        d.text((115,9),"AI 생성 영상",font=font(30),fill=(255,255,255,255),anchor="mt")
        return (54,100,np.asarray(img).copy())
    img = Image.new("RGBA",(600,108),(0,0,0,0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((0,0,599,107),radius=22,fill=(27,18,30,216))
    d.text((25,17),"운보다 AI  ·  금운 선생님",font=font(39),fill=(250,229,189,255))
    return (54,72,np.asarray(img).copy())

def apply(frame, patch):
    x,y,rgba = patch
    h,w = rgba.shape[:2]
    require(x>=0 and y>=0 and x+w<=W and y+h<=H,"OVERLAY_OUT_OF_FRAME")
    region = frame[y:y+h,x:x+w]
    a = rgba[:,:,3:4].astype(np.float32)/255
    region[:] = np.round(region*(1-a)+rgba[:,:,:3][:,:,::-1]*a).astype(np.uint8)

def captions(path):
    def sec(s):
        h,m,ss,ms = map(int,re.split("[:,]",s))
        return h*3600+m*60+ss+ms/1000
    cues=[]
    for block in path.read_text(encoding="utf-8").strip().split("\n\n"):
        rows=block.splitlines()
        a,b=rows[1].split(" --> ")
        cues.append((sec(a),sec(b)," ".join(rows[2:])))
    require([c[2] for c in cues] == EXPECTED,"CAPTIONS_ORIGINAL_MISMATCH")
    require(all(b>a>=0 for a,b,_ in cues) and all(cues[i][1]<=cues[i+1][0] for i in range(len(cues)-1)),"CAPTIONS_TIMING")
    return cues

def portrait(out):
    require(sha(SOURCE)==SOURCE_SHA,"HD_SOURCE_HASH_MISMATCH")
    with Image.open(SOURCE) as im:
        require(im.size==(1024,1536),"HD_SOURCE_SIZE_MISMATCH")
        im.convert("RGB").crop((80,0,944,1536)).save(out/"portrait-9x16.png")
    log("HD_PORTRAIT_READY",sourceSize=[1024,1536],cropSize=[864,1536],sourceSha256=SOURCE_SHA,sourceType=SOURCE_TYPE)

def register(out):
    import torch
    from ampixa_talkinghead import Avatar
    torch.set_num_threads(2)
    require(torch.version.cuda is None,"CPU_ONLY")
    avatar=Avatar(out/"portrait-9x16.png",renderer="realtime",network_backend="onnx")
    require(avatar.network_backend=="onnx","HD_ONNX_REGISTRATION")
    return avatar

def preflight(out):
    from ampixa_talkinghead.detector import FaceLandmarks
    portrait(out)
    with Image.open(out/"portrait-9x16.png") as im:
        rgb=np.asarray(im.convert("RGB"))
    detector=FaceLandmarks()
    try:
        landmarks=detector.crop_landmarks(rgb)
        require(landmarks is not None and landmarks.shape==(203,2) and np.isfinite(landmarks).all(),"HD_FACE_DETECTION")
    finally:
        detector.close()
    avatar=register(out)
    del avatar
    log("HD_FACE_REGISTERED",landmarks=203)
    # Use actual H.264/AAC encoding and the same compositing path before a long render.
    with tempfile.TemporaryDirectory(prefix="full-review-test-") as tmp:
        tmp=pathlib.Path(tmp)
        wav=tmp/"test.wav"
        with wave.open(str(wav),"wb") as w:
            w.setnchannels(1);w.setsampwidth(2);w.setframerate(16000)
            w.writeframes(np.zeros(6400,dtype="<i2").tobytes())
        sample=cv2.cvtColor(cv2.resize(rgb,(W,H)),cv2.COLOR_RGB2BGR)
        apply(sample,brand_patch())
        apply(sample,subtitle_patch(EXPECTED[0]))
        p=encoder(tmp/"test.mp4",wav,25,copy_audio=False)
        try:
            for _ in range(10):
                p.stdin.write(sample.tobytes())
            p.stdin.close()
            require(p.wait(timeout=90)==0,"HD_EDIT_ENCODER_FAILED")
        finally:
            if p.poll() is None:p.kill()
        v,a,d=probe(tmp/"test.mp4")
        require((v["width"],v["height"])==(W,H) and v["codec_name"]=="h264" and a["codec_name"]=="aac" and .3<=d<=.7,"HD_EDIT_TEST_INVALID")
        for phrase in EXPECTED: subtitle_patch(phrase)
        if V3:
            sample_cues=[(i,i+1,p) for i,p in enumerate(EXPECTED)]
            reframed=editorial_crop(sample,6,sample_cues)
            require(reframed.shape==sample.shape,"V3_CROP_SIZE")
        subtitle_patch(EXPECTED[0],title=True)
    log("FULL_EDIT_PREFLIGHT",resolution=[W,H],synthetic=True,publishAllowed=False)

def encoder(path,audio,fps,copy_audio):
    args=["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","bgr24","-s",f"{W}x{H}","-r",str(fps),"-i","pipe:0","-i",str(audio),"-map","0:v:0","-map","1:a:0","-c:v","libx264","-threads","2","-preset","veryfast","-crf","21","-pix_fmt","yuv420p","-c:a","copy" if copy_audio else "aac"]
    if not copy_audio:args += ["-b:a","96k"]
    args += ["-movflags","+faststart",str(path)]
    return subprocess.Popen(args,stdin=subprocess.PIPE)

def render(out):
    portrait(out)
    voice=out/"full-narration.wav"
    expected=wav_seconds(voice)
    require(15<=expected<=40,"NARRATION_LENGTH")
    cmd("ffmpeg","-v","error","-y","-i",str(voice),"-ac","1","-ar","16000","-c:a","pcm_s16le",str(out/"narration-16k.wav"))
    start=time.monotonic()
    avatar=register(out)
    raw=out/"full-raw-motion.mp4"
    avatar.speak(out/"narration-16k.wav",raw)
    require(avatar.backend=="torch-cpu","CPU_RENDER_BACKEND")
    v,a,d=probe(raw)
    require(a is not None and abs(d-expected)<.6,"FULL_MOTION_AUDIO_LENGTH_MISMATCH")
    require(v["width"]>=720 and v["height"]>=1280 and abs(v["width"]/v["height"]-9/16)<.02,"FULL_MOTION_RESOLUTION_MISMATCH")
    log("FULL_MOTION_RENDERED",seconds=d,width=v["width"],height=v["height"],sha256=sha(raw),wallSeconds=round(time.monotonic()-start,1),humanReview=False)
    del avatar

def editorial_crop(frame,t,cues):
    # Gentle reframing at real narration beats, not a claim of new body gestures.
    if not V3:return frame
    groups=PLAN["captionPhrases"]
    second=cues[len(groups[0])+len(groups[1])][0]
    closing=cues[len(groups[0])+len(groups[1])+len(groups[2])][0]
    def ramp(at):
        u=min(1.,max(0.,(t-at)/.65))
        return (1-math.cos(math.pi*u))/2
    zoom=1.0+.075*ramp(second)-.075*ramp(closing)
    cw,ch=round(W/zoom),round(H/zoom)
    x,y=(W-cw)//2,(H-ch)//2
    return cv2.resize(frame[y:y+ch,x:x+cw],(W,H),interpolation=cv2.INTER_CUBIC) if (cw,ch)!=(W,H) else frame

def edit(out):
    raw=out/"full-raw-motion.mp4"
    v,a,d=probe(raw)
    cues=captions(out/"captions.srt")
    require(abs(cues[-1][1]-wav_seconds(out/"full-narration.wav"))<.03,"CAPTIONS_AUDIO_LENGTH_MISMATCH")
    overlays=[(a,b,subtitle_patch(t,title=V3 and i==0)) for i,(a,b,t) in enumerate(cues)]
    brand=brand_patch()
    cap=cv2.VideoCapture(str(raw),cv2.CAP_FFMPEG)
    require(cap.isOpened(),"FULL_MOTION_OPEN_FAILED")
    fps=cap.get(cv2.CAP_PROP_FPS)
    require(20<=fps<=60,"INVALID_FRAME_RATE")
    final=out/NAMES[0]
    p=encoder(final,raw,fps,copy_audio=True)
    count=0; hashes=set();first=None
    try:
        while True:
            ok,frame=cap.read()
            if not ok:break
            require(count<2400,"FRAME_LIMIT")
            hashes.add(hashlib.sha256(cv2.resize(frame,(128,228),interpolation=cv2.INTER_AREA).tobytes()).hexdigest())
            frame=cv2.resize(frame,(W,H),interpolation=cv2.INTER_CUBIC)
            t=count/fps
            frame=editorial_crop(frame,t,cues)
            if first is None:first=frame.copy()
            apply(frame,brand)
            for begin,end,patch in overlays:
                if begin<=t<end:
                    apply(frame,patch)
                    break
            p.stdin.write(frame.tobytes())
            count+=1
        p.stdin.close()
        require(p.wait(timeout=180)==0,"FULL_EDIT_ENCODER_FAILED")
    finally:
        cap.release()
        if p.poll() is None:p.kill()
    require(first is not None and len(hashes)>=150 and len(hashes)/count>.3 and abs(count/fps-d)<.6,"FULL_FRAME_MOTION_INVALID")
    thumb=first.copy()
    apply(thumb,brand)
    apply(thumb,subtitle_patch(EXPECTED[0],title=True))
    Image.fromarray(cv2.cvtColor(thumb,cv2.COLOR_BGR2RGB)).save(out/NAMES[1],"PNG")
    with Image.open(out/NAMES[1]) as im:
        require(im.size==(W,H),"THUMBNAIL_DIMENSIONS")
        im.verify()
    fv,fa,fd=probe(final)
    require((fv["width"],fv["height"])==(W,H) and fv["codec_name"]=="h264" and fa["codec_name"]=="aac" and abs(fd-d)<.6,"FINAL_VIDEO_VALIDATION")
    manifest={"episodeId":E["id"],"sourceSha256":SOURCE_SHA,"nativeSourceResolution":[1024,1536],"croppedSourceResolution":[864,1536],"outputResolution":[W,H],"resampledOutput":True,"durationSeconds":fd,"frames":count,"distinctUncaptionedFrameHashes":len(hashes),"fps":fps,"fullVideoRendered":True,"humanLipSyncReview":False,"commercialApproval":False,"publishAllowed":False,"captions":"measured individual phrase boundaries; not phoneme aligned" if PLAN else "measured sentence boundaries; not phoneme aligned","sourceType":SOURCE_TYPE if ADDITIONAL else "generated resemblance candidate, not original restored","fileSha256":{n:sha(out/n) for n in NAMES[:-1]}}
    if EXPANSION_FULL:
        proof = json.loads((out/"expansion-voice-proof.json").read_text())
        require(proof == {"voice": PLAN["voice"], "narrationSha256": sha(out/"full-narration.wav")}, "EXPANSION_VOICE_PROOF_MISMATCH")
        manifest["expansionVoiceProof"] = proof
    if V3:manifest["editorialStyle"]={"headlineFontPx":94,"captionFontPx":82,"highlight":"selective-yellow","maxCropZoom":1.075,"sourceMotion":"same validated avatar engine; digital crop only","disclosure":"AI 생성 영상"}
    (out/NAMES[-1]).write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding="utf-8")
    log("FULL_EDIT_READY",episodeId=E["id"],seconds=fd,frames=count,uniqueFrames=len(hashes),width=W,height=H,videoSha256=sha(final),commercialApproval=False,humanReview=False,publishAllowed=False)

def export(out,dest):
    require(not ADDITIONAL,"ADDITIONAL_EXPORT_NOT_WIRED")
    fingerprint=cmd("openssl","x509","-in",str(CERT),"-noout","-fingerprint","-sha256").decode().strip().split("=",1)[1]
    require(fingerprint==FINGERPRINT,"CERT_MISMATCH")
    cmd("openssl","x509","-in",str(CERT),"-checkend","3600","-noout")
    for n in NAMES:
        p=out/n
        require(p.is_file() and not p.is_symlink() and 0<p.stat().st_size<CAP,"INVALID_REVIEW_MEMBER:"+n)
    m=json.loads((out/NAMES[-1]).read_text())
    require(m["fullVideoRendered"] is True and all(m[k] is False for k in ("humanLipSyncReview","commercialApproval","publishAllowed")),"UNSAFE_REVIEW_MANIFEST")
    require(all(sha(out/n)==m["fileSha256"][n] for n in NAMES[:-1]),"REVIEW_HASH_MISMATCH")
    archive=out/"full-review.tar.gz"
    with tarfile.open(archive,"w:gz") as tar:
        for n in NAMES:tar.add(out/n,arcname=n,recursive=False)
    require(0<archive.stat().st_size<CAP,"FULL_ARCHIVE_LIMIT")
    dest.mkdir(mode=0o700,parents=True,exist_ok=True)
    require(not list(dest.iterdir()),"EXPORT_NOT_EMPTY")
    p=dest/"geumun-full-review.cms"
    cmd("openssl","cms","-encrypt","-binary","-aes-256-gcm","-in",str(archive),"-outform","DER","-out",str(p),str(CERT))
    require(0<p.stat().st_size<CAP+50000,"CIPHERTEXT_LIMIT")
    log("FULL_ENCRYPTED_REVIEW_READY",ciphertextBytes=p.stat().st_size,ciphertextSha256=sha(p),publishAllowed=False)

if __name__=="__main__":
    os.umask(0o077)
    mode=sys.argv[1]
    out=pathlib.Path(sys.argv[2]).resolve()
    out.mkdir(parents=True,exist_ok=True)
    if mode=="preflight":preflight(out)
    elif mode=="render":render(out)
    elif mode=="edit":edit(out)
    elif mode=="export":export(out,pathlib.Path(sys.argv[3]).resolve())
    else:raise SystemExit("preflight, render, edit, export")
