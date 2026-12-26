"""One short experimental Korean talking-portrait smoke test. No publish/upload."""
import hashlib, json, os, pathlib, subprocess, sys, time, wave
from PIL import Image
ROOT=pathlib.Path(__file__).resolve().parent
OUT=pathlib.Path(sys.argv[2]).resolve()
OUT.mkdir(parents=True,exist_ok=True)
LIB=json.loads((ROOT/'library.json').read_text())
E=LIB['episodes'][0]
assert E['id']=='teacher-v1-01' and LIB['automatedPublicationAllowed'] is False
PORTRAIT=ROOT.parents[2]/LIB['teachers']['money']['portrait']
def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()
def run(*args):
    return subprocess.check_output(args,text=True,stderr=subprocess.STDOUT)

# One-shot short QA phrases, not editorial scripts or a new voice model.
EXPANSION_LINES={
    "teacher-v3-05":"새해의 흐름을 함께 살펴볼까요?",
    "teacher-v3-06":"서로의 마음을 이해하는 시간이 필요해요.",
    "teacher-v3-07":"오늘은 몸과 마음의 균형을 살펴볼게요.",
    "teacher-v3-08":"사업의 흐름을 차분하게 살펴봅시다.",
    "teacher-v3-09":"나에게 맞는 공부 방법을 찾아볼까요?",
}
def expansion_rows():
    assert os.environ.get("PRIVATE_BATCH")=="expansion"
    assert os.environ.get("PRIVATE_TRIGGER_LABEL")=="review-expansion-smoke-20261216-once"
    assert os.environ.get("GITHUB_RUN_ATTEMPT")=="1"
    assert OUT==pathlib.Path(os.environ["RUNNER_TEMP"]).resolve()/"recurring-private"/"expansion"
    record=json.loads((ROOT/"portrait-candidate-receipt.json").read_text())
    rows=record["candidates"]
    assert record["reviewOnly"] is True and record["remoteBytesVerified"] is True
    assert all(record[k] is False for k in ("identityVerified","rightsVerified","motionVerified","renderAllowed","publicationAllowed","dmAllowed"))
    assert len(rows)==5 and {r["storageEpisodeId"] for r in rows}==set(EXPANSION_LINES)
    for row in rows:
        source=OUT/(row["storageEpisodeId"]+".png")
        assert source.is_file() and not source.is_symlink() and source.stat().st_size==row["bytes"] and sha(source)==row["sha256"]
        with Image.open(source) as im:
            assert im.format=="PNG" and im.size==(1024,1536)
            im.verify()
    return rows

if sys.argv[1] in ('voice','expansion-voice'):
    from editorial_review_plan import review_plan
    plan=review_plan(ROOT)
    from huggingface_hub import hf_hub_download
    from melo.api import TTS
    import soundfile as sf
    import numpy as np
    import torch
    torch.set_num_threads(2)
    torch.manual_seed(42)
    rev='0207e5adfc90129a51b6b03d89be6d84360ed323'
    config=hf_hub_download('myshell-ai/MeloTTS-Korean','config.json',revision=rev)
    checkpoint=hf_hub_download('myshell-ai/MeloTTS-Korean','checkpoint.pth',revision=rev)
    expansion_full=bool(plan and plan.get("kind")=="EXPANSION_PRIVATE_V3")
    if expansion_full:
        assert torch.version.cuda is None and sha(pathlib.Path(checkpoint))==plan["voice"]["modelSha256"],"EXPANSION_EXISTING_MODEL_HASH_MISMATCH"
    voice=TTS(language='KR',device='cpu',config_path=config,ckpt_path=checkpoint)
    if sys.argv[1]=='expansion-voice':
        assert torch.version.cuda is None
        for row in expansion_rows():
            eid=row["storageEpisodeId"]; dest=OUT/eid
            dest.mkdir(mode=0o700)
            raw=dest/"raw.wav"
            voice.tts_to_file(EXPANSION_LINES[eid],voice.hps.data.spk2id["KR"],str(raw),speed=1.05,quiet=True)
            audio,sr=sf.read(raw)
            assert 2<=len(audio)/sr<=8 and audio.ndim==1 and np.isfinite(audio).all() and np.max(np.abs(audio))>.01,"EXPANSION_VOICE_INVALID"
            subprocess.run(["ffmpeg","-n","-v","error","-i",str(raw),"-ac","1","-ar","16000","-c:a","pcm_s16le",str(dest/"hook.wav")],check=True)
            (dest/"voice-proof.json").write_text(json.dumps({"voiceSha256":sha(dest/"hook.wav"),"voiceModelSha256":sha(pathlib.Path(checkpoint)),"voiceSpeaker":"KR","voiceProfileVerified":False}))
            print(json.dumps({"stage":"EXPANSION_VOICE_SAMPLE_READY","episodeId":eid,"seconds":round(len(audio)/sr,3),"voiceProfileVerified":False}),flush=True)
        sys.exit(0)
    if plan is not None:
        # Synthesize the exact natural phrases with the already proven voice,
        # then time each caption from actual sample counts. No estimated splits.
        chunks=[]; intervals=[]; offset=0; sr=None
        speed=plan["voice"]["speed"] if expansion_full else 1.05
        for i,line in enumerate(p for group in plan['captionPhrases'] for p in group):
            fn=OUT/f'voice-phrase-{i}.wav'
            voice.tts_to_file(line,voice.hps.data.spk2id['KR'],str(fn),speed=speed,quiet=True)
            samples,rate=sf.read(fn)
            if sr is None:sr=rate
            assert rate==sr and samples.ndim==1 and np.isfinite(samples).all() and np.max(np.abs(samples))>.01,'INVALID_V2_PHRASE_AUDIO'
            # Trim only long edge silence, retain 100ms context around signal.
            active=np.flatnonzero(np.abs(samples)>.003)
            assert len(active)>0,'V2_PHRASE_SILENT'
            margin=round(sr*.10)
            samples=samples[max(0,int(active[0])-margin):min(len(samples),int(active[-1])+margin+1)]
            assert .35<=len(samples)/sr<=8,'INVALID_V2_PHRASE_DURATION'
            if i:
                pause=np.zeros(round(sr*.06),dtype=np.float32)
                chunks.append(pause);offset+=len(pause)
            intervals.append((offset,offset+len(samples),line))
            chunks.append(samples);offset+=len(samples)
        full=np.concatenate(chunks)
        lo,hi=(18,30) if (plan.get('kind') in ('RECURRING_PRIVATE_V3','EXPANSION_PRIVATE_V3') or plan['id'] in ('teacher-v3-01','teacher-v3-02','teacher-v3-03','teacher-v3-04')) else (20,35)
        assert lo<=len(full)/sr<=hi,'EDITORIAL_NARRATION_OUTSIDE_REVIEW_RANGE'
        sf.write(OUT/'full-narration.wav',full,sr,subtype='PCM_16')
        if expansion_full:
            (OUT/'expansion-voice-proof.json').write_text(json.dumps({"voice":plan["voice"],"narrationSha256":sha(OUT/'full-narration.wav')}),encoding='utf-8')
        def stamp(n):
            ms=round(n*1000/sr)
            return f'{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02},{ms%1000:03}'
        (OUT/'captions.srt').write_text('\n\n'.join(f'{i}\n{stamp(a)} --> {stamp(b)}\n{line}' for i,(a,b,line) in enumerate(intervals,1))+'\n',encoding='utf-8')
        print(json.dumps({'stage':'V3_NARRATION_READY' if (plan.get('kind') in ('RECURRING_PRIVATE_V3','EXPANSION_PRIVATE_V3') or plan['id'] in ('teacher-v3-01','teacher-v3-02','teacher-v3-03','teacher-v3-04')) else 'V2_NARRATION_READY','episodeId':plan['id'],'seconds':round(len(full)/sr,3),'phrases':len(intervals),'sha256':sha(OUT/'full-narration.wav'),'voiceModelSha256':sha(pathlib.Path(checkpoint)),'humanReview':False}),flush=True)
        sys.exit(0)
    voice.tts_to_file(E['hook'],voice.hps.data.spk2id['KR'],str(OUT/'raw.wav'),speed=1.0,quiet=True)
    audio,sr=sf.read(OUT/'raw.wav')
    assert 2<=len(audio)/sr<=8 and np.isfinite(audio).all() and np.max(np.abs(audio))>.01,'VOICE_INVALID'
    subprocess.run(['ffmpeg','-y','-v','error','-i',str(OUT/'raw.wav'),'-ac','1','-ar','16000','-c:a','pcm_s16le',str(OUT/'hook.wav')],check=True)
    print(json.dumps({'stage':'VOICE_SMOKE','seconds':round(len(audio)/sr,3),'audioSha256':sha(OUT/'hook.wav'),'voiceModelSha256':sha(pathlib.Path(checkpoint)),'humanReview':False}),flush=True)
    # Prepare the complete narration and sentence-timed captions in the same model session.
    # This is review material, not a claim of final lip sync or a rendered full-length video.
    chunks=[audio]
    intervals=[(0,len(audio),E['hook'])]
    offset=len(audio)
    for i,line in enumerate([E['answer'],E['example'],E['cta']],start=1):
        pause=np.zeros(round(sr*.18),dtype=np.float32)
        chunks.append(pause); offset+=len(pause)
        fn=OUT/f'voice-line-{i}.wav'
        voice.tts_to_file(line,voice.hps.data.spk2id['KR'],str(fn),speed=1.0,quiet=True)
        samples,rate=sf.read(fn)
        assert rate==sr and samples.ndim==1 and np.isfinite(samples).all() and np.max(np.abs(samples))>.01,'INVALID_NARRATION_LINE'
        intervals.append((offset,offset+len(samples),line))
        chunks.append(samples);offset+=len(samples)
    full=np.concatenate(chunks)
    assert 15<=len(full)/sr<=40,'FULL_NARRATION_OUTSIDE_REVIEW_RANGE'
    sf.write(OUT/'full-narration.wav',full,sr,subtype='PCM_16')
    def ts(n):
        ms=round(n*1000/sr)
        return f'{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02},{ms%1000:03}'
    def wrap(line):
        import textwrap
        return '\n'.join(textwrap.wrap(line,width=24,break_long_words=False,break_on_hyphens=False))
    (OUT/'captions.srt').write_text('\n\n'.join(f'{i}\n{ts(a)} --> {ts(b)}\n{wrap(line)}' for i,(a,b,line) in enumerate(intervals,1))+'\n',encoding='utf-8')
    (OUT/'review-manifest.json').write_text(json.dumps({'episodeId':E['id'],'portraitSha256':sha(PORTRAIT),'sourceResolution':[128,258],'fullNarrationSeconds':round(len(full)/sr,3),'captions':'sentence audio boundaries; not word-aligned','fullVideoRendered':False,'humanReview':False,'commercialApproval':False,'publishAllowed':False},ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps({'stage':'FULL_NARRATION_REVIEW','seconds':round(len(full)/sr,3),'sentences':len(intervals),'sha256':sha(OUT/'full-narration.wav'),'fullVideoRendered':False}),flush=True)
elif sys.argv[1]=='expansion-motion':
    import numpy as np
    import torch
    from ampixa_talkinghead import Avatar
    from ampixa_talkinghead.detector import FaceLandmarks
    torch.set_num_threads(2)
    assert torch.version.cuda is None,"CPU_ONLY"
    for row in expansion_rows():
        eid=row["storageEpisodeId"]; dest=OUT/eid
        source=OUT/(eid+".png"); crop=dest/"portrait-9x16.png"
        with Image.open(source) as im:
            im.convert("RGB").crop((80,0,944,1536)).save(crop)
        with Image.open(crop) as im:
            rgb=np.asarray(im.convert("RGB"))
        detector=FaceLandmarks()
        try:
            landmarks=detector.crop_landmarks(rgb)
            assert landmarks is not None and landmarks.shape==(203,2) and np.isfinite(landmarks).all(),"EXPANSION_FACE_LANDMARKS"
        finally:
            detector.close()
        voice_proof=json.loads((dest/"voice-proof.json").read_text())
        assert voice_proof["voiceSha256"]==sha(dest/"hook.wav")
        avatar=Avatar(crop,renderer="realtime",network_backend="onnx")
        assert avatar.network_backend=="onnx"
        print(json.dumps({"stage":"EXPANSION_FACE_REGISTERED","episodeId":eid,"landmarks":203}),flush=True)
        media=dest/"hook-motion.mp4"
        assert not media.exists()
        avatar.speak(dest/"hook.wav",media)
        assert avatar.backend=="torch-cpu"
        meta=json.loads(run("ffprobe","-v","error","-show_streams","-show_format","-of","json",str(media)))
        v=next(s for s in meta["streams"] if s["codec_type"]=="video")
        a=next(s for s in meta["streams"] if s["codec_type"]=="audio")
        dur=float(meta["format"]["duration"])
        with wave.open(str(dest/"hook.wav")) as wav: expected=wav.getnframes()/wav.getframerate()
        assert 2<=dur<=9 and abs(dur-expected)<.5 and int(v["width"])>=128 and int(v["height"])>=128
        raw=run("ffmpeg","-v","error","-i",str(media),"-an","-f","framemd5","-")
        hashes={line.split(",")[-1].strip() for line in raw.splitlines() if line and not line.startswith("#")}
        assert len(hashes)>10 and 1024<=media.stat().st_size<=15000000
        proof={"state":"SHORT_PRIVATE_TECHNICAL_SMOKE_ONLY","episodeId":eid,"sourceSha256":row["sha256"],
            **voice_proof,"landmarks":203,"networkBackend":"onnx","backend":avatar.backend,"seconds":dur,
            "uniqueFrames":len(hashes),"videoCodec":v["codec_name"],"audioCodec":a["codec_name"],
            "videoSha256":sha(media),"bytes":media.stat().st_size,"humanLipSyncReview":False,
            "renderAllowed":False,"publicationAllowed":False,"dmAllowed":False}
        with (dest/"proof.json").open("x") as f:json.dump(proof,f)
        print(json.dumps(proof),flush=True)
        del avatar
elif sys.argv[1]=='face-check':
    import numpy as np
    from ampixa_talkinghead.detector import FaceLandmarks
    with Image.open(PORTRAIT) as im:
        rgb=np.asarray(im.convert('RGB'))
    detector=FaceLandmarks()
    try:
        landmarks=detector.crop_landmarks(rgb)
        assert landmarks is not None and landmarks.shape==(203,2),'NO_FACE_FOUND_IN_ORIGINAL_PORTRAIT'
        assert np.isfinite(landmarks).all(),'INVALID_LANDMARKS'
        # Use the actual avatar registration in a separate check below instead
        # of trusting a non-empty image or substituting a different face.
        print(json.dumps({'stage':'FACE_LANDMARKS_READY','width':rgb.shape[1],'height':rgb.shape[0],'landmarks':len(landmarks),'sha256':sha(PORTRAIT)}),flush=True)
    finally:
        detector.close()
    import torch
    from ampixa_talkinghead import Avatar
    torch.set_num_threads(2)
    with Image.open(PORTRAIT) as im:
        im.convert('RGB').save(OUT/'geumun.png')
    avatar=Avatar(OUT/'geumun.png',renderer='realtime',network_backend='onnx')
    assert avatar.network_backend=='onnx'
    print(json.dumps({'stage':'FACE_PREFLIGHT_REGISTERED','networkBackend':avatar.network_backend}),flush=True)
elif sys.argv[1]=='motion':
    from ampixa_talkinghead import Avatar
    with Image.open(PORTRAIT) as im:
        print(json.dumps({'stage':'PORTRAIT','width':im.width,'height':im.height,'sha256':sha(PORTRAIT)}),flush=True)
        im.convert('RGB').save(OUT/'geumun.png')
    start=time.monotonic()
    # This pinned release supports ONNX feature/motion networks but only torch CPU rendering on Linux.
    import torch
    torch.set_num_threads(2)
    assert torch.version.cuda is None,'CPU_ONLY'
    avatar=Avatar(OUT/'geumun.png',renderer='realtime',network_backend='onnx')
    assert avatar.network_backend=='onnx','UNEXPECTED_NETWORK_BACKEND'
    print(json.dumps({'stage':'AVATAR_REGISTERED','networkBackend':avatar.network_backend,'renderer':'realtime'}),flush=True)
    avatar.speak(OUT/'hook.wav',OUT/'hook-motion.mp4')
    assert avatar.backend=='torch-cpu','UNEXPECTED_RENDER_BACKEND:'+str(avatar.backend)
    print(json.dumps({'stage':'RENDER_BACKEND','backend':avatar.backend}),flush=True)
    p=OUT/'hook-motion.mp4'
    meta=json.loads(run('ffprobe','-v','error','-show_streams','-show_format','-of','json',str(p)))
    v=next(s for s in meta['streams'] if s['codec_type']=='video')
    a=next(s for s in meta['streams'] if s['codec_type']=='audio')
    dur=float(meta['format']['duration'])
    with wave.open(str(OUT/'hook.wav')) as w: expected=w.getnframes()/w.getframerate()
    assert 2<=dur<=9 and abs(dur-expected)<.5,'VIDEO_AUDIO_LENGTH_MISMATCH'
    assert int(v['width'])>=128 and int(v['height'])>=128,'VIDEO_TOO_SMALL'
    raw=run('ffmpeg','-v','error','-i',str(p),'-an','-f','framemd5','-')
    hashes={line.split(',')[-1].strip() for line in raw.splitlines() if line and not line.startswith('#')}
    assert len(hashes)>10,'NO_CHANGING_FRAMES'
    print(json.dumps({'stage':'MOTION_SMOKE','seconds':dur,'width':v['width'],'height':v['height'],'videoCodec':v['codec_name'],'audioCodec':a['codec_name'],'uniqueFrames':len(hashes),'wallSeconds':round(time.monotonic()-start,1),'videoSha256':sha(p),'humanLipSyncReview':False,'commercialApproval':False,'publishAllowed':False}),flush=True)
else: raise SystemExit('voice, face-check or motion required')
