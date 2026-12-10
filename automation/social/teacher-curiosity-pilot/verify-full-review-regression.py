"""Local synthetic-media regression; does not use teacher images or publish anything."""
import hashlib
import json
import pathlib
import subprocess
import tempfile

VERIFIER = pathlib.Path(__file__).resolve().with_name("verify-full-review.mjs")
def run(*args):
    subprocess.run(args, check=True, timeout=180, capture_output=True)
def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
def main():
    with tempfile.TemporaryDirectory(prefix="unboda-review-regression-") as temp:
        p = pathlib.Path(temp)
        video=p/"geumun-full-review.mp4"
        thumb=p/"geumun-thumbnail.png"
        wav=p/"full-narration.wav"
        cap=p/"captions.srt"
        manifest=p/"full-review-manifest.json"
        run("ffmpeg","-v","error","-y","-f","lavfi","-i","testsrc2=size=270x480:rate=25:duration=22","-f","lavfi","-i","sine=frequency=440:sample_rate=16000:duration=22","-vf","scale=1080:1920","-c:v","libx264","-preset","ultrafast","-crf","32","-threads","2","-pix_fmt","yuv420p","-c:a","aac",str(video))
        run("ffmpeg","-v","error","-y","-i",str(video),"-frames:v","1","-threads","1",str(thumb))
        run("ffmpeg","-v","error","-y","-f","lavfi","-i","sine=frequency=440:sample_rate=16000:duration=22",str(wav))
        episode=json.loads(VERIFIER.with_name("library.json").read_text(encoding="utf-8"))["episodes"][0]
        stamps=["00:00:00,000","00:00:05,000","00:00:10,000","00:00:15,000","00:00:22,000"]
        keys=["hook","answer","example","cta"]
        cap.write_text("\n\n".join(f"{i+1}\n{stamps[i]} --> {stamps[i+1]}\n{episode[key]}" for i,key in enumerate(keys))+"\n",encoding="utf-8")
        # A synthetic manifest exercises the contract; does not prove face motion.
        base={"episodeId":"teacher-v1-01","fullVideoRendered":True,"humanLipSyncReview":False,"commercialApproval":False,"publishAllowed":False,"sourceSha256":"1b09df8e84f98e34c24f3fc41a9cec2854f21a5fa59be623a51c684bfd57a116","durationSeconds":22,"frames":550,"fps":25,"distinctUncaptionedFrameHashes":550,"fileSha256":{f.name:digest(f) for f in (video,thumb,wav,cap)}}
        def write(data):
            manifest.write_text(json.dumps(data),encoding="utf-8")
        def check(label, expected=None):
            result=subprocess.run(["node",str(VERIFIER),str(p)],capture_output=True,text=True,timeout=180)
            if expected is None:
                assert result.returncode==0 and json.loads(result.stdout)["technicalReview"]=="passed",(label,result.stderr)
            else:
                assert result.returncode!=0 and expected in result.stderr,(label,result.stdout,result.stderr)
            print(label+": PASS",flush=True)
        original=cap.read_bytes()
        write(base)
        check("synthetic 22s MP4")
        write({**base,"publishAllowed":True})
        check("publication lock","REVIEW_FLAGS")
        write({**base,"frames":549})
        check("frame mismatch","FRAME_COUNT")
        write(base)
        cap.write_bytes(original+b"\n")
        check("caption integrity","FILE_HASHES")
        cap.write_bytes(original.replace(b"--> 00:00:05,000",b"--> 00:00:06,000",1))
        write({**base,"fileSha256":{**base["fileSha256"],"captions.srt":digest(cap)}})
        check("caption overlap","CAPTIONS")
        cap.write_bytes(original)
        write(base)
        cap.write_text(original.decode("utf-8").replace(episode["hook"],"다른 영상의 대본입니다."),encoding="utf-8")
        write({**base,"fileSha256":{**base["fileSha256"],"captions.srt":digest(cap)}})
        check("wrong script with valid hash","CAPTION_SCRIPT_MISMATCH")
        cap.write_bytes(original)
        # Only synthetic media: reuse the existing valid 22-second asset for
        # negative tests by freezing the first frame or replacing its audio.
        valid_video=video.read_bytes()
        run("ffmpeg","-v","error","-y","-loop","1","-framerate","25","-i",str(thumb),"-i",str(wav),"-t","22","-c:v","libx264","-preset","ultrafast","-crf","32","-threads","2","-pix_fmt","yuv420p","-c:a","aac",str(video))
        write({**base,"fileSha256":{**base["fileSha256"],video.name:digest(video)}})
        check("static video with forged motion manifest","DECODED_MOTION_TOO_LOW")
        video.write_bytes(valid_video)
        silent=p.parent/(p.name+"-silent.mp4")
        try:
            run("ffmpeg","-v","error","-y","-i",str(video),"-f","lavfi","-i","anullsrc=r=16000:cl=mono","-map","0:v:0","-map","1:a:0","-t","22","-c:v","copy","-c:a","aac",str(silent))
            video.write_bytes(silent.read_bytes())
        finally:
            silent.unlink(missing_ok=True)
        write({**base,"fileSha256":{**base["fileSha256"],video.name:digest(video)}})
        check("silent video with valid codec and hash","DECODED_AUDIO_TOO_QUIET")
        video.write_bytes(valid_video)
        write(base)
        (p/"extra.txt").write_text("test",encoding="utf-8")
        check("unexpected member","UNEXPECTED_MEMBERS")
        print("9/9 synthetic-media checks passed; no human or commercial approval",flush=True)
if __name__=="__main__":
    main()
