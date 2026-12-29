"""Read-only handoff from the existing five-speaker benchmark to human review.

No synthesis, model download, media rendering, claims, DB or publication.
Expected SHA-256 values MUST come from independently trusted private run/review
records, never from the same untrusted directory. Matching bytes and attestation
shape do not authenticate the reviewer, grant rights, or authorize a render.
"""
import argparse
import copy
import datetime
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import sys
import tempfile

ROOT = Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location('independent_voice_benchmark', ROOT / 'independent-voice-benchmark.py')
BENCH = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(BENCH)
need = BENCH.need

GATES = {**BENCH.GATES, 'privateRenderPlanningAuthorized': False, 'actualAudioReviewProven': False}
VERSION_KEYS = {'supertonic', 'onnxruntime', 'numpy', 'soundfile'}
REVIEW_FLAGS = ('pronunciationAccepted', 'distinctSpeakerAccepted', 'characterToneAccepted')
BINDING_KEYS = ('episodeId', 'teacher', 'category', 'style', 'portraitSha256',
                'originalVideoSha256', 'commonWavSha256', 'characterWavSha256',
                'commonPcmSha256', 'characterPcmSha256')


def hex_digest(value):
    return isinstance(value, str) and re.fullmatch(r'[0-9a-f]{64}', value) is not None


def canonical_digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False,
                                     separators=(',', ':')).encode('utf-8')).hexdigest()


def verified_json(path, expected_sha):
    # Hash exactly the bytes parsed, not a second read of a mutable path.
    need(path.is_file() and not path.is_symlink() and path.stat().st_size < 10_000_000, 'SAFE_JSON_REQUIRED')
    raw=path.read_bytes()
    actual_sha=hashlib.sha256(raw).hexdigest()
    need(len(raw)<10_000_000 and hex_digest(expected_sha) and actual_sha==expected_sha,'TRUSTED_JSON_DIGEST_MISMATCH')
    return json.loads(raw.decode('utf-8')),actual_sha


def review_packet(receipt, receipt_sha, expected_sha, hashes):
    """Pure binding check; caller must independently verify all actual source bytes."""
    need(hex_digest(expected_sha) and receipt_sha == expected_sha, 'BENCHMARK_RECEIPT_TRUSTED_DIGEST_MISMATCH')
    need(receipt.get('state') == 'AUDIO_SAMPLES_TECHNICAL_CHECK_ONLY', 'ACTUAL_BENCHMARK_STATE_REQUIRED')
    need(set(hashes) == set(BENCH.ASSETS) and all(hex_digest(x) for x in hashes.values()), 'PINNED_ASSET_MANIFEST_REQUIRED')
    plan = receipt.get('plan', {})
    versions = plan.get('installedVersions', {})
    need(set(versions) == VERSION_KEYS and versions.get('supertonic') == BENCH.SDK_VERSION and
         all(isinstance(v,str) and re.fullmatch(r'[0-9][A-Za-z0-9.+-]{0,70}',v) for v in versions.values()), 'REAL_SDK_VERSION_RECORD_REQUIRED')
    entries = BENCH.specs()
    need(plan == BENCH.plan_record(hashes, entries, versions), 'EXACT_BENCHMARK_PLAN_REQUIRED')
    samples = receipt.get('samples', [])
    need(isinstance(samples,list) and len(samples)==10, 'TEN_EXISTING_AUDIO_SAMPLES_REQUIRED')
    by_episode = {}
    all_wav = set()
    all_pcm = set()
    for entry, actual in zip(entries, samples):
        need(actual.get('entry') == entry, 'EXACT_SAMPLE_BINDING_REQUIRED')
        m = actual.get('metrics', {})
        wav, pcm = m.get('sha256'), m.get('pcmSha256')
        need(hex_digest(wav) and hex_digest(pcm) and wav not in all_wav and pcm not in all_pcm, 'DUPLICATE_OR_INVALID_AUDIO_HASH')
        all_wav.add(wav); all_pcm.add(pcm)
        key = entry['episodeId']
        row = by_episode.setdefault(key, {k:entry[k] for k in BINDING_KEYS[:6]})
        need(all(row[k] == entry[k] for k in BINDING_KEYS[:6]), 'TEACHER_VOICE_OR_PORTRAIT_DRIFT')
        kind = entry['kind']
        need(kind in ('common','character') and kind+'WavSha256' not in row, 'SAMPLE_KIND_DUPLICATE')
        row[kind+'WavSha256'] = wav; row[kind+'PcmSha256'] = pcm
    rows = list(by_episode.values())
    need(len(rows)==5 and len({x['style'] for x in rows})==5 and all(set(x)==set(BINDING_KEYS) for x in rows), 'FIVE_EXACT_INDEPENDENT_PRESET_BINDINGS_REQUIRED')
    packet = dict(schemaVersion=1, state='AUDIO_REVIEW_PACKET_ONLY', benchmarkReceiptSha256=receipt_sha,
                  modelRepository=BENCH.MODEL, modelRevision=BENCH.REVISION,
                  sdkVersion=BENCH.SDK_VERSION, assetManifestDigest=canonical_digest(hashes),
                  licenseSha256=hashes['LICENSE'], candidates=rows, **GATES)
    return packet


def verify_review_attestation(packet, record, actual_sha, expected_sha):
    """Validate exact reviewed content, NOT a reviewer's identity or legal authority."""
    need(hex_digest(expected_sha) and actual_sha == expected_sha, 'REVIEW_ATTESTATION_TRUSTED_DIGEST_MISMATCH')
    expected = {'schemaVersion','state','reviewPacketDigest','benchmarkReceiptSha256','modelRepository',
                'modelRevision','licenseSha256','reviewedAtUtc','reviewerEvidenceId',
                'commercialModelUseConfirmed','commercialPortraitUseConfirmed','candidates'}
    need(isinstance(record,dict) and set(record)==expected, 'ATTESTATION_SCHEMA_REQUIRED')
    need(record['schemaVersion']==1 and record['state']=='EXPLICIT_AUDIO_REVIEW_ATTESTATION' and
         record['reviewPacketDigest']==canonical_digest(packet) and
         all(record[k]==packet[k] for k in ('benchmarkReceiptSha256','modelRepository','modelRevision','licenseSha256')), 'ATTESTATION_SOURCE_BINDING_MISMATCH')
    stamp=record['reviewedAtUtc']
    need(isinstance(stamp,str) and re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ',stamp), 'REVIEW_TIME_FORMAT_REQUIRED')
    try: datetime.datetime.fromisoformat(stamp.replace('Z','+00:00'))
    except ValueError: raise ValueError('REVIEW_TIME_INVALID')
    need(isinstance(record['reviewerEvidenceId'],str) and re.fullmatch(r'[A-Za-z0-9_-]{6,128}',record['reviewerEvidenceId']), 'REVIEW_EVIDENCE_REFERENCE_REQUIRED')
    need(record['commercialModelUseConfirmed'] is True and record['commercialPortraitUseConfirmed'] is True, 'EXPLICIT_RIGHTS_REVIEW_REQUIRED')
    rows=record['candidates']
    need(isinstance(rows,list) and len(rows)==5, 'ALL_FIVE_AUDIO_REVIEWS_REQUIRED')
    for actual, bound in zip(rows,packet['candidates']):
        need(isinstance(actual,dict) and set(actual)==set(BINDING_KEYS+REVIEW_FLAGS) and
             all(actual[k]==bound[k] for k in BINDING_KEYS), 'REVIEWED_TEACHER_OR_AUDIO_BINDING_MISMATCH')
        need(all(actual[k] is True for k in REVIEW_FLAGS), 'ALL_AUDIO_QUALITY_ATTESTATIONS_REQUIRED')
    return dict(schemaVersion=1,state='ATTESTATION_CONTENT_MATCHED_NOT_AUTHORIZATION',
                reviewPacketDigest=canonical_digest(packet),benchmarkReceiptSha256=packet['benchmarkReceiptSha256'],
                attestationSha256=actual_sha,matchedCandidateCount=5,
                nextReview='authenticated reviewer and rights confirmation; private long-form audiovisual review; separate runtime approval',
                **GATES)


def verify_local_inputs(model_dir, manifest, output, expected_sha):
    hashes=BENCH.preflight(model_dir,manifest)
    need(output.is_dir() and not output.is_symlink(), 'EXISTING_BENCHMARK_DIRECTORY_REQUIRED')
    receipt_path=output/'receipt.json'
    receipt,actual_sha=verified_json(receipt_path,expected_sha)
    packet=review_packet(receipt,actual_sha,expected_sha,hashes)
    # Reuse the existing benchmark's exact WAV readback, never resynthesize.
    need(BENCH.verify_existing(output,receipt['plan'])==receipt and BENCH.digest(receipt_path)==actual_sha,'BENCHMARK_READBACK_CHANGED')
    return packet


def self_test():
    # Metadata-only fixtures. No synthetic WAV, benchmark execution or model inference.
    dig=lambda value:hashlib.sha256(value.encode()).hexdigest()
    hashes={x:dig(x) for x in BENCH.ASSETS}
    entries=BENCH.specs()
    plan=BENCH.plan_record(hashes,entries,{'supertonic':BENCH.SDK_VERSION,'onnxruntime':'1.0','numpy':'1.0','soundfile':'1.0'})
    receipt={'state':'AUDIO_SAMPLES_TECHNICAL_CHECK_ONLY','plan':plan,'samples':[
        {'entry':e,'metrics':{'sha256':dig(e['file']+'wav'),'pcmSha256':dig(e['file']+'pcm')}} for e in entries]}
    claimed_sha=dig('metadata-only fixture')
    packet=review_packet(receipt,claimed_sha,claimed_sha,hashes)
    record={k:packet[k] for k in ('benchmarkReceiptSha256','modelRepository','modelRevision','licenseSha256')}
    record.update(schemaVersion=1,state='EXPLICIT_AUDIO_REVIEW_ATTESTATION',reviewPacketDigest=canonical_digest(packet),
                  reviewedAtUtc='2026-12-23T00:00:00Z',reviewerEvidenceId='synthetic-fixture',
                  commercialModelUseConfirmed=True,commercialPortraitUseConfirmed=True,
                  candidates=[{**x,**{k:True for k in REVIEW_FLAGS}} for x in packet['candidates']])
    att_sha=dig('synthetic review fixture')
    result=verify_review_attestation(packet,record,att_sha,att_sha)
    need(result['matchedCandidateCount']==5 and all(result[k] is False for k in ('renderAllowed','runtimeAllowed','publicationAllowed','actualAudioReviewProven','privateRenderPlanningAuthorized')), 'ATTESTATION_MUST_NOT_ENABLE_RUNTIME')
    tests=['exact_five_bindings_never_authorize_runtime']
    def reject(name, fn, code):
        try: fn()
        except ValueError as exc:
            need(code in str(exc),'UNEXPECTED_REJECTION:'+name+':'+str(exc)); tests.append(name); return
        raise RuntimeError('MISSING_REJECTION:'+name)
    reject('wrong_trusted_receipt_digest',lambda:review_packet(receipt,claimed_sha,dig('other'),hashes),'TRUSTED_DIGEST_MISMATCH')
    for name,change,code in [
        ('missing_sample',lambda r:r['samples'].pop(),'TEN_EXISTING_AUDIO'),
        ('teacher_sample_swap',lambda r:r['samples'].__setitem__(0,r['samples'][2]),'EXACT_SAMPLE_BINDING'),
        ('duplicate_pcm',lambda r:r['samples'][2]['metrics'].__setitem__('pcmSha256',r['samples'][0]['metrics']['pcmSha256']),'DUPLICATE_OR_INVALID_AUDIO'),
        ('synthetic_sdk_record',lambda r:r['plan'].__setitem__('installedVersions',{'fixture':'synthetic-only'}),'REAL_SDK_VERSION'),
        ('runtime_flag_tamper',lambda r:r['plan'].__setitem__('runtimeAllowed',True),'EXACT_BENCHMARK_PLAN')]:
        bad=copy.deepcopy(receipt); change(bad)
        reject(name,lambda:review_packet(bad,claimed_sha,claimed_sha,hashes),code)
    reject('wrong_trusted_attestation_digest',lambda:verify_review_attestation(packet,record,att_sha,dig('other')),'TRUSTED_DIGEST_MISMATCH')
    for name,change,code in [
        ('stale_review_packet',lambda r:r.__setitem__('reviewPacketDigest',dig('stale')),'ATTESTATION_SOURCE_BINDING'),
        ('wrong_license',lambda r:r.__setitem__('licenseSha256',dig('wrong')),'ATTESTATION_SOURCE_BINDING'),
        ('unconfirmed_model_rights',lambda r:r.__setitem__('commercialModelUseConfirmed',False),'EXPLICIT_RIGHTS_REVIEW'),
        ('partial_teacher_review',lambda r:r['candidates'].pop(),'ALL_FIVE_AUDIO_REVIEWS'),
        ('reviewed_wav_drift',lambda r:r['candidates'][0].__setitem__('commonWavSha256',dig('different')),'REVIEWED_TEACHER_OR_AUDIO'),
        ('unaccepted_pronunciation',lambda r:r['candidates'][0].__setitem__('pronunciationAccepted',False),'ALL_AUDIO_QUALITY'),
        ('forged_render_permission',lambda r:r.__setitem__('renderAllowed',True),'ATTESTATION_SCHEMA')]:
        bad=copy.deepcopy(record); change(bad)
        reject(name,lambda:verify_review_attestation(packet,bad,att_sha,att_sha),code)
    with tempfile.TemporaryDirectory(prefix='voice-handoff-metadata-') as temp:
        path=Path(temp)/'fixture.json'; raw=b'{"fixture":true}'
        path.write_bytes(raw); exact_sha=hashlib.sha256(raw).hexdigest()
        need(verified_json(path,exact_sha)==({'fixture':True},exact_sha),'VERIFIED_JSON_READBACK')
        tests.append('verified_exact_json_bytes')
        path.write_bytes(b'{"fixture":false}')
        reject('altered_attestation_file',lambda:verified_json(path,exact_sha),'TRUSTED_JSON_DIGEST_MISMATCH')
    print(json.dumps(dict(state='SYNTHETIC_METADATA_ONLY',tests=tests,actualAudioGenerated=False,**GATES),ensure_ascii=False))


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--self-test',action='store_true')
    parser.add_argument('--model-dir',type=Path); parser.add_argument('--asset-manifest',type=Path)
    parser.add_argument('--benchmark-dir',type=Path); parser.add_argument('--expected-benchmark-sha256')
    parser.add_argument('--attestation',type=Path); parser.add_argument('--expected-attestation-sha256')
    args=parser.parse_args()
    inputs=(args.model_dir,args.asset_manifest,args.benchmark_dir,args.expected_benchmark_sha256,args.attestation,args.expected_attestation_sha256)
    if args.self_test:
        need(not any(inputs),'SELF_TEST_EXCLUSIVE'); self_test(); return
    need(all(inputs[:4]),'EXISTING_VERIFIED_ASSETS_AND_TRUSTED_BENCHMARK_DIGEST_REQUIRED')
    need(bool(args.attestation)==bool(args.expected_attestation_sha256),'TRUSTED_ATTESTATION_INPUT_PAIR_REQUIRED')
    packet=verify_local_inputs(*inputs[:4])
    if args.attestation:
        record,actual_sha=verified_json(args.attestation,args.expected_attestation_sha256)
        result=verify_review_attestation(packet,record,actual_sha,args.expected_attestation_sha256)
        print(json.dumps(result,ensure_ascii=False))
    else:
        print(json.dumps(dict(packet=packet,reviewPacketDigest=canonical_digest(packet)),ensure_ascii=False))


if __name__=='__main__':
    try: main()
    except Exception as exc:
        print(f'BLOCKED_FAIL_CLOSED: {type(exc).__name__}: {exc}',file=sys.stderr); sys.exit(1)
