import json
import os
import time
import uuid
from datetime import datetime, timezone
from decimal import Decimal
import boto3

from drain_parser import compress_logs
from bedrock_agent import analyze_with_bedrock

REGION = os.environ.get("AWS_REGION", "ap-southeast-2")
S3_BUCKET = os.environ.get("S3_BUCKET", "")
DDB_TABLE = os.environ.get("DDB_TABLE", "LogLensIncidents")
SNS_TOPIC_ARN = os.environ.get("SNS_TOPIC_ARN", "")

s3 = boto3.client("s3", region_name=REGION)
ddb = boto3.resource("dynamodb", region_name=REGION)
sns = boto3.client("sns", region_name=REGION)

CORS_HEADERS = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
}


def _to_ddb(obj):
    if isinstance(obj, float):
        return Decimal(str(obj))
    if isinstance(obj, dict):
        return {k: _to_ddb(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_to_ddb(v) for v in obj]
    return obj


def _from_ddb(obj):
    if isinstance(obj, Decimal):
        return float(obj) if obj % 1 else int(obj)
    if isinstance(obj, dict):
        return {k: _from_ddb(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_from_ddb(v) for v in obj]
    return obj


def _response(status: int, body: dict):
    return {"statusCode": status, "headers": CORS_HEADERS, "body": json.dumps(body)}


def _build_handoff_md(incident_id: str, source: str, rca: dict, metrics: dict) -> str:
    chain_lines = "\n".join(
        f"{i+1}. **{n.get('stage')} — {n.get('label')}:** {n.get('detail')}"
        for i, n in enumerate(rca.get("causal_chain", []))
    )
    fix = rca.get("recommended_fix", {})
    return (
        f"## ❄️ Incident Post-Mortem: {rca.get('title')} (`{incident_id}`)\n"
        f"- **Service:** `{source}` | **Severity:** `{rca.get('severity')}`\n"
        f"- **Winter On-Call Verdict:** **{rca.get('sleep_verdict')}** — {rca.get('sleep_reason')}\n"
        f"- **LogLens Compression:** {metrics['raw_lines']} raw lines → {metrics['unique_templates']} templates "
        f"(**{metrics['token_savings_percent']}% LLM tokens saved**)\n\n"
        f"### Root Cause\n{rca.get('root_cause')}\n\n"
        f"### Causal Chain\n{chain_lines}\n\n"
        f"### Recommended Fix: {fix.get('title', '')}\n```\n{fix.get('code_or_config', '')}\n```\n"
        f"**Verify:** {fix.get('verification_step', '')}\n"
    )


def lambda_handler(event, context):
    method = (event.get("requestContext", {}).get("http", {}).get("method") or event.get("httpMethod") or "POST").upper()
    path = event.get("rawPath") or event.get("path") or "/analyze"

    if method == "OPTIONS":
        return _response(200, {"ok": True})

    # GET /incidents — Return recent incident history from DynamoDB
    if method == "GET" and "incidents" in path:
        try:
            table = ddb.Table(DDB_TABLE)
            items = table.scan(Limit=20).get("Items", [])
            items = [_from_ddb(it) for it in items]
            items.sort(key=lambda x: x.get("created_at", ""), reverse=True)
            return _response(200, {"incidents": items[:15]})
        except Exception as exc:
            return _response(500, {"error": str(exc)})

    # POST /analyze or POST /ingest — Compress, Archive, Diagnose, Persist, Alert
    start_ts = time.time()
    try:
        raw_body = event.get("body") or "{}"
        payload = json.loads(raw_body) if isinstance(raw_body, str) else raw_body
    except Exception:
        return _response(400, {"error": "Invalid JSON body"})

    raw_log = (payload.get("log") or payload.get("logs") or "").strip()
    source = (payload.get("source") or "winter-prod-service").strip()
    if not raw_log:
        return _response(400, {"error": "Missing 'log' field in request body"})

    incident_id = f"INC-{uuid.uuid4().hex[:6].upper()}"
    created_at = datetime.now(timezone.utc).isoformat()

    # 1. Drain-style log compression
    metrics = compress_logs(raw_log)

    # 2. Archive raw log to S3
    s3_key = f"incidents/{incident_id}.log"
    s3_saved = False
    if S3_BUCKET:
        try:
            s3.put_object(Bucket=S3_BUCKET, Key=s3_key, Body=raw_log.encode("utf-8"), ContentType="text/plain")
            s3_saved = True
        except Exception:
            s3_saved = False

    # 3. Smart Event-Driven AI Trigger (Skip Bedrock if 100% healthy!)
    if metrics["is_healthy"]:
        model_used = "skipped (healthy — $0.00 AI cost)"
        rca = {
            "title": "All Systems Healthy — No Anomalies",
            "severity": "P4",
            "sleep_verdict": "Safe to Defer Until Morning",
            "sleep_reason": "Zero error or warning patterns detected. Enjoy your winter evening — no action needed!",
            "summary": f"LogLens parsed {metrics['raw_lines']} lines into {metrics['unique_templates']} healthy templates and skipped LLM inference to save 100% of AI costs.",
            "root_cause": "None — system operating normally.",
            "causal_chain": [
                {"id": "1", "stage": "Trigger", "label": "Healthy Traffic", "detail": f"{metrics['raw_lines']} normal log events ingested."},
                {"id": "2", "stage": "Impact", "label": "Zero Errors", "detail": "Skipped Bedrock invocation ($0.00 AI spend)."},
            ],
            "recommended_fix": {
                "title": "No Action Required",
                "code_or_config": "# System is healthy — keep monitoring active",
                "verification_step": "Continue normal monitoring.",
            },
        }
    else:
        rca, model_used = analyze_with_bedrock(metrics["compressed_text"], source)

    handoff_md = _build_handoff_md(incident_id, source, rca, metrics)
    latency_ms = int((time.time() - start_ts) * 1000)

    # 4. Trigger Amazon SNS email alert for P1 / P2 critical outages
    sns_sent = False
    if SNS_TOPIC_ARN and rca.get("severity") in ("P1", "P2"):
        try:
            sns.publish(
                TopicArn=SNS_TOPIC_ARN,
                Subject=f"[{rca.get('severity')}] LogLens Alert: {rca.get('title')}",
                Message=f"{rca.get('sleep_verdict')}: {rca.get('sleep_reason')}\n\nRoot Cause:\n{rca.get('root_cause')}\n\nIncident ID: {incident_id}",
            )
            sns_sent = True
        except Exception:
            sns_sent = False

    record = {
        "incidentId": incident_id,
        "created_at": created_at,
        "source": source,
        "metrics": metrics,
        "rca": rca,
        "handoff_md": handoff_md,
        "aws_proof": {
            "region": REGION,
            "s3_bucket": S3_BUCKET or "not-configured",
            "s3_key": s3_key if s3_saved else "not-saved",
            "dynamodb_table": DDB_TABLE,
            "bedrock_model": model_used,
            "sns_alert_sent": sns_sent,
            "latency_ms": latency_ms,
        },
    }

    # 5. Persist incident in DynamoDB
    try:
        table = ddb.Table(DDB_TABLE)
        table.put_item(Item=_to_ddb(record))
    except Exception as exc:
        record["aws_proof"]["dynamodb_warning"] = str(exc)

    return _response(200, record)