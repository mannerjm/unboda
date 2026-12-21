"""One isolated, offline Supertonic-3 audio-only experiment. Never render or publish.

Preflight: python independent-voice-benchmark.py --model-dir ASSETS --asset-manifest HASHES.json
Run once: add --output-dir PRIVATE_NEW_DIR --execute-audio-only
HASHES.json must be independently verified against the official exact revision:
{"repository":"Supertone/supertonic-3","revision":"724fb5abbf5502583fb520898d45929e62f02c0b",
 "files":{"LICENSE":"<sha256>","config.json":"<sha256>", ...}}
No model/SDK download, network calls, paid service, custom style, new portrait, MP4,
reservation, runtime credential or deployment is part of this script.
"""
import argparse
import array
import hashlib
import importlib.metadata
import json
import math
import os
from pathlib import Path
import re
import resource
import sys
import tempfile
import time
import wave

ROOT = Path(__file__).resolve().parent
MODEL = 'Supertone/supertonic-3'
REVISION = '724fb5abbf5502583fb520898d45929e62f02c0b'
SDK_VERSION = '1.3.1'
SDK_WHEEL_SHA256 = '0079c9d4166008b8a6eeae95f20c092148786b7232192dd3dd9f358960c6c077'
STYLES = ('F1','F2','F3','F4','F5','M1','M2','M3','M4','M5')
ASSETS = ('LICENSE','config.json','onnx/tts.json','onnx/unicode_indexer.json',
          'onnx/duration_predictor.onnx','onnx/text_encoder.onnx',
          'onnx/vector_estimator.onnx','onnx/vocoder.onnx') + tuple('voice_styles/'+s+'.json' for s in STYLES)
# Provisional IDs, not approved voice identities. Existing 4-teacher pipeline untouched.
TEACHERS = (
    ('teacher-v3-05','태운','period','M1','새해의 흐름을 함께 살펴볼까요?'),
    ('teacher-v3-06','화담','compatibility','F1','서로의 마음을 이해하는 시간이 필요해요.'),
    ('teacher-v3-07','청온','health','F2','오늘은 몸과 마음의 균형을 살펴볼게요.'),
    ('teacher-v3-08','태산','business','M2','사업의 흐름을 차분하게 살펴봅시다.'),
    ('teacher-v3-09','문성','growth','M3','나에게 맞는 공부 방법을 찾아볼까요?'),
)
COMMON = '오늘은 잠시 멈추고 마음을 차분히 살펴볼까요?'
SETTINGS = {'language':'ko','totalSteps':8,'speed':1.05,'sampleRate':44100,'pcmBits':16,'channels':1}
GATES = dict(reviewOnly=True, voiceIdentityVerified=False, ownerAudioReview=False,
             ownerAudiovisualReview=False, commercialModelApproval=False,
             lipSyncVerified=False, reservationAllowed=False, renderAllowed=False,
             runtimeAllowed=False, publicationAllowed=False, dmAllowed=False)

def need(ok, code):
    if not ok: raise ValueError(code)

def digest(path):
    need(path.is_file() and not path.is_symlink(), 'REGULAR_FILE_REQUIRED:'+str(path))
    h = hashlib.sha256()
    with path.open('rb') as stream:
        for b in iter(lambda: stream.read(1024*1024), b''): h.update(b)
    return h.hexdigest()

def read_json(path):
    need(path.is_file() and not path.is_symlink() and path.stat().st_size < 10_000_000, 'SAFE_JSON_REQUIRED')
    return json.loads(path.read_text(encoding='utf-8'))

def write_new(path, obj):
    with path.open('x', encoding='utf-8') as stream:
        json.dump(obj, stream, ensure_ascii=False, indent=2, sort_keys=True)
        stream.write('\n'); stream.flush(); os.fsync(stream.fileno())

def specs(voice=None, portraits=None):
    voice = voice if voice is not None else read_json(ROOT/'expanded-voice-review.json')
    portraits = portraits if portraits is not None else read_json(ROOT/'portrait-candidate-receipt.json')
    need(voice['reviewOnly'] is True and voice['voiceIdentityVerified'] is False and len(voice['candidates'])==5
         and voice['evidence']['runId']==49782555257 and voice['evidence']['attempt']==1,
         'EXISTING_SINGLE_SPEAKER_REVIEW_REQUIRED')
    need(portraits['reviewOnly'] is True and portraits['remoteBytesVerified'] is True and len(portraits['candidates'])==5,
         'EXACT_EXISTING_PORTRAITS_REQUIRED')
    need(len({t[3] for t in TEACHERS}) == 5, 'UNIQUE_PRESETS_REQUIRED')
    out=[]
    for (eid, teacher, category, style, phrase), v, p in zip(TEACHERS, voice['candidates'], portraits['candidates']):
        need((v['episodeId'],v['teacher'],v['category'],v['sourceSpeaker'],v['privateBytesVerified']) ==
             (eid,teacher,category,'KR',True), 'EXISTING_VOICE_BINDING')
        need((p['storageEpisodeId'],p['teacher'],p['category'],p['sha256'],p['remoteBytesVerified']) ==
             (eid,teacher,category,v['portraitSha256'],True), 'EXACT_PORTRAIT_BINDING')
        need(v['voiceModelSha256']=='48e3ff3fd0b5348e095f0468e60ae727507564100f58142ef3a922ead6e0a4d0',
             'EXACT_ORIGINAL_KR_MODEL_REQUIRED')
        need(all(re.fullmatch(r'[0-9a-f]{64}',v[k]) for k in ('videoSha256','portraitSha256','voiceModelSha256')),
             'EXACT_RECEIPT_DIGESTS_REQUIRED')
        for kind, line in (('common',COMMON),('character',phrase)):
            out.append(dict(file=f'{eid}-{kind}.wav',episodeId=eid,teacher=teacher,category=category,style=style,
                            kind=kind,text=line,originalVideoSha256=v['videoSha256'],portraitSha256=v['portraitSha256'],
                            originalVoiceModelSha256=v['voiceModelSha256']))
    return out

def preflight(model_dir, manifest):
    need(model_dir.is_dir() and not model_dir.is_symlink(), 'LOCAL_MODEL_DIR_REQUIRED')
    m=read_json(manifest)
    need((m.get('repository'),m.get('revision'))==(MODEL,REVISION),'PINNED_MODEL_REVISION_REQUIRED')
    expected=m.get('files',{})
    need(set(expected)==set(ASSETS),'COMPLETE_ASSET_HASH_MANIFEST_REQUIRED')
    for rel in ASSETS:
        p=model_dir/rel
        need(all(not x.is_symlink() for x in [p,*[a for a in p.parents if a!=model_dir and model_dir in a.parents]]),
             'SYMLINK_ASSET_BLOCKED:'+rel)
        h=expected[rel]
        need(isinstance(h,str) and re.fullmatch(r'[0-9a-f]{64}',h) and digest(p)==h,'MODEL_ASSET_HASH_MISMATCH:'+rel)
        if rel.endswith('.onnx'): need(p.stat().st_size>1_000_000,'ONNX_POINTER_OR_TRUNCATED:'+rel)
    # All ten must be genuine separate style documents. Same JSON under another name is not acceptable.
    style_hashes=[]
    for style in STYLES:
        content=read_json(model_dir/'voice_styles'/f'{style}.json')
        need(isinstance(content,dict) and bool(content),'INVALID_STYLE_JSON')
        style_hashes.append(hashlib.sha256(json.dumps(content,sort_keys=True,separators=(',',':')).encode()).hexdigest())
    need(len(set(style_hashes))==len(STYLES),'DUPLICATE_STYLE_DOCUMENT')
    return expected

def wav_metrics(path):
    need(path.is_file() and not path.is_symlink() and path.stat().st_size <= 2_000_000,'SAFE_PCM_FILE_REQUIRED')
    with wave.open(str(path),'rb') as w:
        need((w.getnchannels(),w.getsampwidth(),w.getframerate(),w.getcomptype())==(1,2,44100,'NONE'),'PCM_FORMAT')
        n=w.getnframes(); raw=w.readframes(n)
    need(len(raw)==n*2 and 1<=n/44100<=12,'PCM_DURATION_OR_TRUNCATED')
    samples=array.array('h'); samples.frombytes(raw)
    if sys.byteorder!='little': samples.byteswap()
    peak=max(abs(x) for x in samples)/32768
    rms=math.sqrt(sum(x*x for x in samples)/n)/32768
    clipping=sum(abs(x)>=32760 for x in samples)/n
    active=sum(abs(x)>=100 for x in samples)/n
    need(peak>=.02 and rms>=.002 and active>=.10 and clipping<=.005,'SILENT_OR_CLIPPED_PCM')
    return dict(sha256=digest(path),pcmSha256=hashlib.sha256(raw).hexdigest(),bytes=path.stat().st_size,
                samples=n,seconds=round(n/44100,6),peak=round(peak,6),rms=round(rms,6),
                clippedFraction=round(clipping,6),activeFraction=round(active,6))

def plan_record(model_hashes, entries, versions):
    return dict(schemaVersion=1,state='AUDIO_ONLY_BENCHMARK_CANDIDATE',repository=MODEL,revision=REVISION,
                sdkVersion=SDK_VERSION,sdkOfficialWheelSha256=SDK_WHEEL_SHA256,assets=model_hashes,
                settings=SETTINGS,entries=entries,installedVersions=versions,**GATES)

def verify_existing(output, planned):
    need(output.is_dir() and not output.is_symlink(),'UNSAFE_EXISTING_OUTPUT')
    need((output/'receipt.json').is_file(),'PARTIAL_OR_IN_FLIGHT_REVIEW_DO_NOT_REGENERATE')
    need(read_json(output/'plan.json')==planned,'EXISTING_BENCHMARK_PLAN_MISMATCH')
    result=read_json(output/'receipt.json')
    need(result['plan']==planned and result['state']=='AUDIO_SAMPLES_TECHNICAL_CHECK_ONLY' and
         len(result['samples'])==len(planned['entries']),'EXISTING_BENCHMARK_RECEIPT_MISMATCH')
    need(set(p.name for p in output.iterdir())=={'plan.json','receipt.json',*[e['file'] for e in planned['entries']]},
         'EXISTING_BENCHMARK_FILE_SET_MISMATCH')
    for entry, actual in zip(planned['entries'],result['samples']):
        need(actual['entry']==entry and actual['metrics']==wav_metrics(output/entry['file']),'EXISTING_AUDIO_HASH_MISMATCH')
        need(isinstance(actual['elapsedSeconds'],(int,float)) and math.isfinite(actual['elapsedSeconds']) and actual['elapsedSeconds']>=0,
             'EXISTING_TIMING_INVALID')
    check_distinct(result['samples'])
    return result

def check_distinct(samples):
    common=[r['metrics']['pcmSha256'] for r in samples if r['entry']['kind']=='common']
    need(len(common)==5 and len(set(common))==5,'COMMON_PHRASE_DUPLICATE_PCM')
    need(len({r['metrics']['pcmSha256'] for r in samples})==10,'DUPLICATE_AUDIO_PCM')

def execute(model_dir, output, hashes, entries):
    # No download or remote execution. Only the pinned, locally installed public CPU SDK.
    versions={n:importlib.metadata.version(n) for n in ('supertonic','onnxruntime','numpy','soundfile')}
    need(versions['supertonic']==SDK_VERSION,'PINNED_SDK_VERSION_REQUIRED')
    planned=plan_record(hashes,entries,versions)
    if output.exists() or output.is_symlink():
        verify_existing(output,planned)
        return {'state':'REUSED_EXACT_AUDIO_BENCHMARK','samples':len(entries),**GATES}
    need(output.parent.is_dir() and not output.parent.is_symlink(),'EXISTING_PRIVATE_PARENT_REQUIRED')
    need(model_dir.resolve() not in output.resolve().parents and output.resolve() not in model_dir.resolve().parents,
         'SEPARATE_ASSET_AND_OUTPUT_DIRECTORY_REQUIRED')
    os.environ['HF_HUB_OFFLINE']='1'; os.environ['TRANSFORMERS_OFFLINE']='1'
    os.environ['HF_HUB_DISABLE_TELEMETRY']='1'
    import numpy as np
    import onnxruntime as ort
    from supertonic import TTS
    providers=set(ort.get_available_providers())
    need('CPUExecutionProvider' in providers and providers<= {'CPUExecutionProvider','AzureExecutionProvider'},'CPU_ONLY_REQUIRED')
    # A previously verified manifest is required; offline flags are defense in depth.
    output.mkdir(mode=0o700) # exclusive claim; incomplete claim deliberately retained on failure
    write_new(output/'plan.json',planned)
    before=time.perf_counter()
    tts=TTS(model='supertonic-3',model_dir=model_dir,auto_download=False)
    model_load_s=round(time.perf_counter()-before,4)
    rows=[]
    for entry in entries:
        name=entry['file']; path=output/name
        need(not path.exists(),'NO_SAMPLE_OVERWRITE')
        np.random.seed(int(hashlib.sha256(name.encode()).hexdigest()[:8],16))
        # The input is a hash-verified official preset from the pinned release, never cloned reference audio.
        style=tts.get_voice_style_from_path(str(model_dir/'voice_styles'/f"{entry['style']}.json"))
        start=time.perf_counter()
        wav, duration=tts.synthesize(text=entry['text'],lang='ko',voice_style=style,total_steps=8,speed=1.05)
        need(np.isfinite(wav).all(),'NONFINITE_WAVEFORM')
        tts.save_audio(wav,str(path))
        metrics=wav_metrics(path)
        elapsed=round(time.perf_counter()-start,4)
        rows.append(dict(entry=entry,metrics=metrics,elapsedSeconds=elapsed,realTimeFactor=round(elapsed/metrics['seconds'],4)))
    check_distinct(rows)
    # Review-only results: different PCM hashes are NOT evidence that listeners perceive independent speakers.
    result=dict(state='AUDIO_SAMPLES_TECHNICAL_CHECK_ONLY',plan=planned,samples=rows,
                modelLoadSeconds=model_load_s,processPeakRssKiB=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss)
    write_new(output/'receipt.json',result)
    verify_existing(output,planned)
    return {'state':result['state'],'samples':len(rows),'modelLoadSeconds':model_load_s,**GATES}

def self_test():
    entries=specs(); need(len(entries)==10,'TEN_REVIEW_SAMPLES')
    need(len({e['style'] for e in entries})==5,'FIVE_PRESETS')
    tests=[]
    def rejected(name, fn, needle):
        try: fn()
        except (ValueError, FileNotFoundError) as exc:
            need(needle in str(exc),f'WRONG_REJECTION:{name}:{exc}'); tests.append(name); return
        raise RuntimeError('TEST_SHOULD_REJECT:'+name)
    with tempfile.TemporaryDirectory(prefix='synthetic-voice-benchmark-') as temp:
        root=Path(temp); missing=root/'missing'
        rejected('missing_model_preflight',lambda:preflight(missing,root/'manifest.json'),'LOCAL_MODEL_DIR_REQUIRED')
        model=root/'assets'; model.mkdir(); manifest=root/'manifest.json'
        write_new(manifest,{'repository':MODEL,'revision':'wrong','files':{}})
        rejected('wrong_revision',lambda:preflight(model,manifest),'PINNED_MODEL_REVISION_REQUIRED')
        manifest.unlink(); write_new(manifest,{'repository':MODEL,'revision':REVISION,'files':{}})
        rejected('incomplete_manifest',lambda:preflight(model,manifest),'COMPLETE_ASSET_HASH_MANIFEST_REQUIRED')
        def fixture(path, frequency=220, amplitude=5000):
            with wave.open(str(path),'wb') as w:
                w.setnchannels(1); w.setsampwidth(2); w.setframerate(44100)
                a=array.array('h',(int(amplitude*math.sin(2*math.pi*frequency*i/44100)) for i in range(44100)))
                if sys.byteorder!='little': a.byteswap()
                w.writeframes(a.tobytes())
        silence=root/'silence.wav'; fixture(silence,amplitude=0)
        rejected('silent_wav',lambda:wav_metrics(silence),'SILENT_OR_CLIPPED_PCM')
        bad=root/'clipped.wav'
        with wave.open(str(bad),'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(44100); w.writeframes(b'\xff\x7f'*44100)
        rejected('clipped_wav',lambda:wav_metrics(bad),'SILENT_OR_CLIPPED_PCM')
        partial=root/'partial'; partial.mkdir()
        plan=plan_record({},entries,{'fixture':'synthetic-only'})
        rejected('partial_output_no_retry',lambda:verify_existing(partial,plan),'PARTIAL_OR_IN_FLIGHT')
        output=root/'completed-fixture'; output.mkdir(); write_new(output/'plan.json',plan)
        rows=[]
        for i,e in enumerate(entries):
            p=output/e['file']; fixture(p,frequency=220+i*31)
            rows.append({'entry':e,'metrics':wav_metrics(p),'elapsedSeconds':0.1})
        receipt={'state':'AUDIO_SAMPLES_TECHNICAL_CHECK_ONLY','plan':plan,'samples':rows}
        write_new(output/'receipt.json',receipt)
        need(verify_existing(output,plan)==receipt,'VALID_FIXTURE_REUSE'); tests.append('valid_synthetic_receipt_reuse')
        dup=[dict(r) for r in rows]; dup[2]['metrics']=dup[0]['metrics']
        rejected('duplicate_common_audio',lambda:check_distinct(dup),'COMMON_PHRASE_DUPLICATE_PCM')
        with (output/entries[0]['file']).open('ab') as stream: stream.write(b'altered')
        rejected('altered_audio_reuse',lambda:verify_existing(output,plan),'EXISTING_AUDIO_HASH_MISMATCH')
    print(json.dumps({'state':'SYNTHETIC_SELF_TEST_PASS','tests':tests,'realAudioGenerated':False,**GATES},ensure_ascii=False))

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--self-test',action='store_true'); parser.add_argument('--model-dir',type=Path)
    parser.add_argument('--asset-manifest',type=Path); parser.add_argument('--output-dir',type=Path)
    parser.add_argument('--execute-audio-only',action='store_true')
    args=parser.parse_args()
    if args.self_test:
        need(not any((args.model_dir,args.asset_manifest,args.output_dir,args.execute_audio_only)),'SELF_TEST_EXCLUSIVE')
        self_test(); return
    need(args.model_dir and args.asset_manifest,'LOCAL_ASSETS_AND_MANIFEST_REQUIRED')
    entries=specs(); hashes=preflight(args.model_dir,args.asset_manifest)
    if args.execute_audio_only:
        need(args.output_dir is not None,'PRIVATE_OUTPUT_REQUIRED')
        print(json.dumps(execute(args.model_dir,args.output_dir,hashes,entries),ensure_ascii=False))
    else:
        need(args.output_dir is None,'PREFLIGHT_NO_OUTPUT')
        print(json.dumps({'state':'LOCAL_ASSET_PREFLIGHT_ONLY','entries':entries,**GATES},ensure_ascii=False))

if __name__=='__main__':
    try: main()
    except Exception as exc:
        print(f'BLOCKED_FAIL_CLOSED: {type(exc).__name__}: {exc}',file=sys.stderr); sys.exit(1)
