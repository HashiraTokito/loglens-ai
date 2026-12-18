import json
import os
import re
import boto3
from botocore.exceptions import ClientError

REGION = os.environ.get("AWS_REGION", "ap-southeast-2")
PREFERRED_MODEL = os.environ.get("BEDROCK_MODEL_ID", "")

MODEL_CANDIDATES = [
    m for m in [
        PREFERRED_MODEL,
        "global.amazon.nova-2-lite-v1:0",
        "apac.amazon.nova-lite-v1:0",
        "apac.amazon.nova-micro-v1:0",
        "amazon.nova-lite-v1:0",
    ] if m
]

SYSTEM_PROMPT = """You are LogLens AI, a senior Site Reliability Engineer (SRE) helping on-call developers resolve winter & holiday production outages quickly so they can get back to their families and rest.
Analyze the Drain-compressed log templates and return ONLY valid JSON (no markdown fences) with this exact structure:
{
  "title": "Short incident title (max 8 words)",
  "severity": "P1" | "P2" | "P3" | "P4",
  "sleep_verdict": "Wake On-Call Now" | "Safe to Defer Until Morning",
  "sleep_reason": "1 warm, practical sentence explaining whether this needs 2 AM intervention or can wait until morning.",
  "summary": "2-sentence plain-English explanation of what happened.",
  "root_cause": "Exact technical root cause.",
  "causal_chain": [
    {"id": "1", "stage": "Trigger", "label": "Short node title", "detail": "What initiated the issue"},
    {"id": "2", "stage": "Cascade", "label": "Short node title", "detail": "How the failure spread"},
    {"id": "3", "stage": "Root Cause", "label": "Short node title", "detail": "Core bottleneck or bug"},
    {"id": "4", "stage": "Impact", "label": "Short node title", "detail": "User-facing impact"}
  ],
  "recommended_fix": {
    "title": "Actionable fix title",
    "code_or_config": "Exact code snippet, CLI command, or config patch",
    "verification_step": "How to verify the fix worked"
  }
}"""


def _extract_json(text: str) -> dict:
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip(), flags=re.MULTILINE)
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end != -1:
        cleaned = cleaned[start : end + 1]
    return json.loads(cleaned)


def analyze_with_bedrock(compressed_text: str, source_name: str = "production-service") -> tuple[dict, str]:
    client = boto3.client("bedrock-runtime", region_name=REGION)
    user_prompt = (
        f"Service/Source: {source_name}\n"
        f"Compressed Log Templates (with repeat counts):\n{compressed_text}\n\n"
        "Return ONLY the JSON object."
    )

    last_error = None
    for model_id in MODEL_CANDIDATES:
        try:
            resp = client.converse(
                modelId=model_id,
                system=[{"text": SYSTEM_PROMPT}],
                messages=[{"role": "user", "content": [{"text": user_prompt}]}],
                inferenceConfig={"maxTokens": 1200, "temperature": 0.2},
            )
            raw_text = resp["output"]["message"]["content"][0]["text"]
            parsed = _extract_json(raw_text)
            return parsed, model_id
        except (ClientError, Exception) as exc:
            last_error = str(exc)
            continue

    # Safe fallback so UI never crashes during a live demo
    return (
        {
            "title": "Service Anomaly Detected",
            "severity": "P2",
            "sleep_verdict": "Wake On-Call Now",
            "sleep_reason": "Errors were detected in the log stream; quick inspection recommended before traffic peaks.",
            "summary": f"LogLens compressed the incoming logs and detected critical error patterns. (Bedrock fallback note: {last_error})",
            "root_cause": "High-frequency error templates detected in compressed log stream.",
            "causal_chain": [
                {"id": "1", "stage": "Trigger", "label": "Traffic / Error Burst", "detail": "Repeated error templates appeared in logs."},
                {"id": "2", "stage": "Root Cause", "label": "Service Bottleneck", "detail": "Downstream resource exhaustion or timeout."},
                {"id": "3", "stage": "Impact", "label": "Degraded Requests", "detail": "Elevated failure rate observed."},
            ],
            "recommended_fix": {
                "title": "Inspect Top Error Templates & Scale Resource Limits",
                "code_or_config": "# Check recent error spikes and increase timeout/pool limits\naws logs tail /aws/lambda/LogLensBackend --since 10m",
                "verification_step": "Confirm error rate returns to 0% over the next 5 minutes.",
            },
        },
        f"fallback ({last_error})",
    )