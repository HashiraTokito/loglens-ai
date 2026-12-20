<div align="center">

# ❄️ LogLens AI — Winter On-Call Relief

**Silence 2 AM winter outages before your cocoa cools.**  
*Serverless Drain Log Compression + Amazon Bedrock Root-Cause Debugger built on AWS (`ap-southeast-2`)*

[![Live Demo](https://img.shields.io/badge/🚀_Live_Demo-AWS_Amplify-0284c7?style=for-the-badge)](https://loglens-ai.amplify.app)
[![Live API](https://img.shields.io/badge/⚡_Live_API-API_Gateway-f59e0b?style=for-the-badge)](https://ej81930wlf.execute-api.ap-southeast-2.amazonaws.com/default/LogLensBackend)
[![AWS Services](https://img.shields.io/badge/☁️_AWS-7_Serverless_Services-FF9900?style=for-the-badge&logo=amazonwebservices&logoColor=white)](#aws-architecture-ap-southeast-2)
[![Token Savings](https://img.shields.io/badge/📉_LLM_Tokens_Saved-72%25–80.6%25-10b981?style=for-the-badge)](#measurable-engineering-benchmarks)

[![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?style=flat-square&logo=python&logoColor=white)](backend/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](frontend/)
[![React Flow](https://img.shields.io/badge/React_Flow-Causal_Graph-ff0072?style=flat-square)](frontend/src/components/CausalGraph.jsx)
[![WeMakeDevs Winter Hacks](https://img.shields.io/badge/WeMakeDevs-Winter_Hacks_2026-6366f1?style=flat-square)](https://www.wemakedevs.org/aws/winter)

</div>

---

- **Live Demo:** https://loglens-ai.amplify.app
- **Live AWS API Endpoint:** https://ej81930wlf.execute-api.ap-southeast-2.amazonaws.com/default/LogLensBackend

LogLens AI is a serverless, event-driven SRE copilot for the worst season to be
on call. Paste, stream, or upload a raw production log; LogLens compresses it
with a Drain-style parser, runs root-cause analysis on Amazon Bedrock, and hands
you a severity, a causal fault-timeline, a copy-paste fix, a GitHub-ready
post-mortem, and — most importantly — a straight answer to the only question
that matters at 2 AM in December: **wake up now, or sleep until morning?**

---

## The Problem — and the Winter On-Call Relief Angle

Holiday traffic peaks (flash sales, travel surges, midnight batch settlements)
collide with skeleton crews, cold-cache autoscaling, and engineers who would
rather be asleep or with their families. In a real winter outage you get:

- thousands of noisy log lines, most of which are the same three failures
  repeated with different timestamps and request IDs;
- a raw LLM bill (and context-window waste) if you paste all of it into a model;
- pages you cannot triage: is this a wake-now P1 or a
  fine-till-9 AM anomaly?

LogLens attacks all three:

1. **Drain-style compression** masks timestamps, UUIDs, IPs, hex addresses,
   IDs, metrics, and numbers into `<TIMESTAMP>`, `<ID>`, `<IP>`, `<METRIC>`
   tokens and collapses raw lines into a handful of unique templates — cutting
   the prompt sent to Bedrock by 70–85%.
2. **Event-driven AI spend** — if a stream contains zero WARN/ERROR-class
   patterns, Bedrock is never invoked: $0.00 AI cost for healthy traffic.
3. **A sleep verdict** — every incident returns
   `Wake On-Call Now` or `Safe to Defer Until Morning`, with a warm, practical
   reason, so nobody's night (or nobody's morning) is ruined unnecessarily.

P1/P2 verdicts automatically publish an Amazon SNS on-call email, every raw log
is archived to S3, and every incident record persists to DynamoDB — so the
console doubles as an audit trail.

---

## Measurable Engineering Benchmarks

Measured on this repository's bundled demo presets using the exact masking and
compression math the Lambda's Drain parser runs in production.

| Benchmark | Result | Notes |
| --- | --- | --- |
| Christmas Flash-Sale DB Pool Exhaustion (outage preset) | 47 raw lines → 12 unique templates, **77.6% LLM token reduction** | 21 error-class lines detected; Bedrock RCA invoked |
| Winter Fog Travel 502 Storm (outage preset) | 46 raw lines → 12 unique templates, **76.9% LLM token reduction** | 22 error-class lines detected; Bedrock RCA invoked |
| New Year Midnight Java OOM (outage preset) | 50 raw lines → 15 unique templates, **72.0% LLM token reduction** | 25 error-class lines detected; Bedrock RCA invoked |
| Healthy Traffic preset | 38 raw lines → 8 unique templates, **80.6% token reduction** | 0 errors / 0 warnings — Bedrock invocation skipped: **$0 AI cost** |
| Token-savings band across all presets | **72.0% – 80.6%** | Drain-style `<*>` masking + template grouping, capped at top 40 templates per incident |
| Lambda execution time | **sub-second** for the full healthy-path pipeline (compress → S3 archive → skip → DynamoDB persist); Bedrock RCA path returns in the single-digit seconds the console's latency metric reports per incident (`aws_proof.latency_ms`) | warm-start target |
| Production frontend bundle | renders verified headlessly (jsdom smoke test) against `dist/` before deploy | `frontend/smoke.mjs` |

---

## AWS Architecture (ap-southeast-2)

```mermaid
flowchart TD
    U["Engineer's Browser"] --> A["AWS Amplify Hosting\nLogLens React Console"]
    A -->|"POST { source, log }"| GW["Amazon API Gateway\nLogLensBackend endpoint"]
    A -->|"GET incidents"| GW
    GW --> L["AWS Lambda — LogLensBackend\nDrain Parser compression"]
    L -->|"archive raw log\nincidents/<incidentId>.log"| S3["Amazon S3"]
    L -->|"compressed templates only"| BR["Amazon Bedrock\nSRE RCA engine (Nova)"]
    BR -->|"rca, severity, sleep verdict,\nrecommended fix"| L
    L -->|"persist incident record\n(metrics, rca, handoff_md, aws_proof)"| DDB["Amazon DynamoDB\nLogLensIncidents"]
    L -->|"publish P1/P2 on-call email"| SNS["Amazon SNS"]
    DDB -->|"recent incidents feed"| GW
    classDef aws fill:#0f1b2d,stroke:#4cc2ff,color:#e8edf7;
    class A,GW,L,S3,BR,DDB,SNS aws;
```

Every response carries an `aws_proof` block — region, Bedrock model used, S3
bucket/key, DynamoDB table, SNS alert status, and end-to-end latency — so any
verdict shown in the console can be traced back to real AWS resources in
`ap-southeast-2`.

---

## Local Setup

### Frontend (`frontend/`)

Requirements: Node.js 20+.

```bash
cd frontend
npm install
npm run dev        # webpack dev server on http://localhost:5173
```

Production build (outputs to `frontend/dist/` — deploy this directory to
Amplify):

```bash
npm run build
```

Optional: verify the built bundle renders the full UI before deploying:

```bash
node smoke.mjs     # headless render test against dist/
```

The console talks to the live API Gateway endpoint above; no local backend is
required.

### Backend (`backend/`)

Requirements: Python 3.12+ with `boto3` installed, and AWS credentials with
access to Bedrock, S3, DynamoDB, and SNS in `ap-southeast-2`.

```bash
cd backend
pip install boto3
```

The Lambda reads its configuration from environment variables:

| Variable | Purpose | Example |
| --- | --- | --- |
| `AWS_REGION` | Region for every client (default `ap-southeast-2`) | `ap-southeast-2` |
| `S3_BUCKET` | Raw-log archive bucket (blank disables S3 writes) | `loglens-raw-logs` |
| `DDB_TABLE` | Incident persistence table (default `LogLensIncidents`) | `LogLensIncidents` |
| `SNS_TOPIC_ARN` | On-call alert topic for P1/P2 (blank disables alerts) | `arn:aws:sns:ap-southeast-2:...:loglens-alerts` |
| `BEDROCK_MODEL_ID` | Preferred Bedrock model; falls back through Nova candidates | `global.amazon.nova-2-lite-v1:0` |

Package and deploy the function (e.g. zip `lambda_function.py`,
`drain_parser.py`, and `bedrock_agent.py` together — this repo's artifact is
`backend.zip`) and point API Gateway's `LogLensBackend` route at it with
POST/GET/OPTIONS methods.

Smoke-test the deployed endpoint directly:

```bash
curl -X POST "https://ej81930wlf.execute-api.ap-southeast-2.amazonaws.com/default/LogLensBackend" \
  -H "Content-Type: application/json" \
  -d '{"source":"curl-demo","log":"2026-12-25T09:14:11.911Z ERROR [checkout-service] db pool exhausted 502 Bad Gateway"}'

curl "https://ej81930wlf.execute-api.ap-southeast-2.amazonaws.com/default/LogLensBackend"
```

---

## AI Tool Disclosure

This project was built with the **Kiro IDE** (AI-assisted agentic development of
the React console, webpack pipeline, and this documentation) and root-cause
analysis in the product itself is powered by **Amazon Bedrock**. All benchmarks
above are measured from this repository's own presets and pipeline code.
