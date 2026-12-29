# Existing five-teacher audiovisual review (private only)

The December 16 technical smoke run 49782555257 already produced five existing MP4s, one per additional teacher. All five exact byte receipts are linked in expanded-voice-review.json and cross-checked with the portrait-candidate receipt. **Do not regenerate the five smoke clips.** They used the same KR speaker; distinct speaker identity, pronunciation, lip synchronization, owner approval and rights for these five are still not established.

When authenticated private source retrieval is available, copy the exact five MP4s into an access-controlled local directory, keeping their original filenames. Do not publish them or place them into this repository or a shared artifact. Run the local-only comparison utility if ffmpeg with rubberband is installed:

    node automation/social/teacher-curiosity-pilot/expanded-voice-review.mjs /private/existing-mp4s /private/listening-review

This verifies every exact file hash before extracting any audio. It produces original.wav and proposed.wav, and a local receipt per teacher. Same duration, restrained pitch and EQ adjustments preserve intelligibility as a design objective, not a verified result. Audio-only comparisons are proposed color variations of the **same speaker**, not nine verified voices. No video render, no TTS, no provider call, no new uploads. Re-running with the same inputs only verifies and reuses the exact comparison files; inconsistent or missing inputs fail closed.

Listen to each original and proposed tone; review the original MP4 directly for facial consistency, Korean pronunciation, lip timing and unnatural motion. Do not infer lip sync approval for a full episode from a short test. Record explicit review for the exact original and chosen proposed audio; further work on distinct voices may be required. No review pass is automatically recorded. The original four teacher runtime, regular private reservations and existing publication draft are unchanged. Full-length rendering for additional five, expanded scheduling and public dispatch remain separately gated. 


## Independent preset benchmark — 2026-12-21 KST

This is the **next outstanding step**, not a repeat of the completed tone-filter comparison or existing smoke videos. The five exact original MP4s were directly retrieved and hash-verified 5/5; sampled visual review and the owner's confirmation of the five fictional AI portraits' commercial-use rights are recorded in [the existing review checkpoint](https://github.com/mannerjm/unboda/pull/651#issuecomment-7860523081). Audio audition, fine lip-sync, model rights review and five-teacher runtime approval are still open. Historical receipts are unchanged.

Candidate: [Supertonic 3 exact model revision](https://huggingface.co/Supertone/supertonic-3/tree/724fb5abbf5502583fb520898d45929e62f02c0b) with local CPU SDK [supertonic 1.3.1](https://pypi.org/project/supertonic/1.3.1/); model weights and SDK have different licenses. The [model license](https://huggingface.co/Supertone/supertonic-3/blob/724fb5abbf5502583fb520898d45929e62f02c0b/LICENSE) has use restrictions; review them before any business runtime. Synthetic disclosure, no impersonation, and non-medical/non-financial editorial safeguards remain required. No voice cloning, custom styles, paid service, network fetching or re-render.

Provisional presets: Taeun M1, Hwadam F1, Cheongon F2, Taesan M2, Munseong M3. These IDs are not approved identities, ages or perceived voice characteristics. The two short samples per preset use one identical neutral Korean phrase for blind comparison and the exact prior character smoke line for context. Ten WAVs only, no new editorial episode or MP4. Audio SHA/PCM hash, duration, clipping, signal presence, speed and peak RAM are logged; different waveforms do not prove different perceived speakers or accurate pronunciation.

The current execution environment could not retrieve model weights. No real audio has been synthesized and no model has been installed. Only a synthetic standard-library self-test was run. When independently source-verified local assets and SDK become available, use the existing script:

    python automation/social/teacher-curiosity-pilot/independent-voice-benchmark.py --self-test
    python automation/social/teacher-curiosity-pilot/independent-voice-benchmark.py --model-dir /private/verified-assets --asset-manifest /private/verified-hashes.json
    python automation/social/teacher-curiosity-pilot/independent-voice-benchmark.py --model-dir /private/verified-assets --asset-manifest /private/verified-hashes.json --output-dir /private/independent-voice-review --execute-audio-only

The input manifest must identify the exact repository/revision and full set of independently verified SHA-256 file digests. Use a locally verified CPU-only installation and the official SDK wheel checksum recorded in the script. Auto-download is disabled. Separate private output and an exclusive directory claim prevent re-generation; a completed matching receipt is read back and reused, a partial or altered output is blocked, not blindly re-run. A later quality reviewer must actually hear and compare the ten new samples; no automatic pass of perceived speaker identity, pronunciation, commercial model use, lip-sync, rendering, runtime, reservation, publication or DM. Existing 4-person production path is unchanged.

## Exact voice-review handoff — 2026-12-23 KST

The existing five-preset benchmark produces technical evidence only. Use the new
read-only `expanded-voice-handoff.py` after **actual** benchmark output exists:
it reuses the benchmark's existing exact asset and WAV readback, never regenerates
samples. It binds each of the five additional teacher/category/portrait/preset
identities to both exact WAV and PCM hashes, model revision, manifest and license.
The expected benchmark receipt SHA-256 must come from an independently trusted
private run record, not from the output directory that is being verified.

    python automation/social/teacher-curiosity-pilot/expanded-voice-handoff.py --self-test
    python automation/social/teacher-curiosity-pilot/expanded-voice-handoff.py \
      --model-dir /private/verified-assets --asset-manifest /private/verified-hashes.json \
      --benchmark-dir /private/independent-voice-review --expected-benchmark-sha256 TRUSTED_SHA256

In review context, compare the actual ten clips. If an authenticated reviewer and
rights holder provide explicit review evidence, bind a separate JSON attestation
to the emitted `reviewPacketDigest`, exact `benchmarkReceiptSha256`,
`modelRepository`, `modelRevision`, `licenseSha256`, `reviewedAtUtc` (UTC ISO
seconds), `reviewerEvidenceId`, `schemaVersion: 1`, and
`state: EXPLICIT_AUDIO_REVIEW_ATTESTATION`. Include explicit
`commercialModelUseConfirmed` and `commercialPortraitUseConfirmed`; include all
five exact candidate rows with `pronunciationAccepted`, `distinctSpeakerAccepted`,
and `characterToneAccepted` only when actually attested. Never manufacture or
self-approve the attestation. Add `--attestation /private/review.json
--expected-attestation-sha256 TRUSTED_REVIEW_SHA256` to validate exact contents.
A matching attestation is NOT reviewer authentication, rights proof or authorization.
Actual private long-form audiovisual review, lip synchronization and separately
authorized runtime promotion are still required. All reservation/render/runtime,
public upload and DM flags stay false, and the existing four-teacher pipeline is
unchanged. The new 17-case self-test uses metadata fixtures only, never audio,
and is wired into the existing private-script-qa job; no new job or schedule.

## Existing local voice selected — 2026-12-23 KST

The owner explicitly chose the existing MeloTTS CPU method instead of a new provider. Independent speaker verification is no longer a prerequisite to start private long-form QA; it is not claimed or inferred. No external API, billing, new model, old video regeneration, or public dispatch. Historical independent benchmark and receipts remain intact as historical review. The first actual full-length expansion pilot uses the previously verified Taeun portrait, the unused pre-existing new-year editorial draft, exact previously used KR model digest and speed 1.05, and the existing V3 face/render/edit/decode stack. The exact owner-triggered label is `review-expansion-full-taeun-20261223-once`; one new MP4 at `teacher-expansion-full/2026-12-23/teacher-v3-05.mp4`, private-only, no daily reservation, no overwrite, no retry after uncertainty. No other additional teacher is triggered by this label. Technical pass and exact private readback are required before further full-length pilots. Do not reuse this candidate ID as a fresh editorial episode after production. Existing four-person pipeline and publication/DM gates are unchanged.
