"""Private v2 input contract. Historical v1 remains the default when no plan is supplied."""
import json
import os
import subprocess
from pathlib import Path

def review_plan(root):
    value = os.environ.get("TEACHER_REVIEW_PLAN")
    claim = os.environ.get("TEACHER_RECURRING_CLAIM")
    if not value:
        if claim:
            raise RuntimeError("RECURRING_PLAN_REQUIRED")
        return None
    plan = json.loads(Path(value).read_text(encoding="utf-8"))
    if plan.get("kind") == "RECURRING_PRIVATE_V3":
        if not claim:
            raise RuntimeError("RECURRING_CLAIM_REQUIRED")
        raw = subprocess.check_output(["node", str(root / "recurring-render-input.mjs"), claim], timeout=30)
        if plan != json.loads(raw):
            raise RuntimeError("RECURRING_CANONICAL_PLAN_MISMATCH")
        return plan
    if claim:
        raise RuntimeError("RECURRING_HISTORICAL_PLAN_MISMATCH")
    if plan.get("kind") == "EXPANSION_PRIVATE_V3":
        raw = subprocess.check_output(["node", str(root / "expanded-local-render-plan.mjs"), "plan"], timeout=30)
        if plan != json.loads(raw):
            raise RuntimeError("EXPANSION_FULL_CANONICAL_PLAN_MISMATCH")
        return plan
    if plan.get("id") in ("teacher-v3-02", "teacher-v3-03", "teacher-v3-04"):
        # Same canonical Node plan and exact source bytes as the independent verifier.
        # No untrusted input path or approval bypass.
        raw = subprocess.check_output(["node", str(root / "generate.mjs"),
                                       "--review-episode=" + plan["id"]], timeout=15)
        expected = json.loads(raw)
        if plan != expected:
            raise RuntimeError("V3_ADDITIONAL_PLAN_MISMATCH")
        return plan
    version = {"teacher-v2-01": "v2", "teacher-v3-01": "v3"}.get(plan.get("id"))
    if version is None:
        raise RuntimeError("UNKNOWN_EDITORIAL_PLAN")
    source = json.loads((root / ("editorial-" + version + ".json")).read_text(encoding="utf-8"))
    episode = next(e for e in source["episodes"] if e["id"] == plan["id"])
    lines = [episode[k] for k in ("hook", "answer", "example", "cta")]
    if (plan.get("id") != episode["id"] or plan.get("narration") != lines
        or plan.get("captionPhrases") != episode["captionPhrases"]
        or plan.get("commentKeywordFuture") != "돈"
        or plan.get("disclosure") != "AI 생성 영상"
        or any(plan.get(k) is not False for k in ("automatedPublicationAllowed", "paidGenerationAllowed", "dmAllowed"))
        or plan.get("renderStatus") != "NOT_RENDERED"
        or plan.get("rightsStatus") != "UNVERIFIED"):
        raise RuntimeError("V2_EDITORIAL_PLAN_MISMATCH")
    for line, group in zip(lines, plan["captionPhrases"]):
        if not group or " ".join(group) != line or any(not s or len(s) > 18 for s in group):
            raise RuntimeError("V2_CAPTION_PLAN_INVALID")
    if version == "v3" and plan.get("emphasis") != episode["emphasis"]:
        raise RuntimeError("V3_EMPHASIS_MISMATCH")
    return plan
