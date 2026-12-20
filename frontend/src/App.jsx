// App.jsx — LogLens AI — Winter On-Call Relief dashboard
// Dark-mode SRE console wired to the live AWS API Gateway backend in
// ap-southeast-2 (Drain compression -> S3 -> Bedrock RCA -> DynamoDB -> SNS).

import { useCallback, useEffect, useRef, useState } from "react";
import CausalGraph from "./CausalGraph";
import { PRESETS, LIVE_STREAM_LINES } from "./sampleLogs";

const API_URL =
  "https://ej81930wlf.execute-api.ap-southeast-2.amazonaws.com/default/LogLensBackend";

const CURL_ONE_LINER =
  `curl -X POST "${API_URL}" -H "Content-Type: application/json" ` +
  `-d '{"source":"curl-demo","log":"2026-12-25T09:14:11.911Z ERROR [checkout-service] db pool exhausted 502 Bad Gateway"}'`;

const PIPELINE_STEPS = [
  { label: "Ingest + Drain Compress", icon: "🧊" },
  { label: "Archive Raw Log to S3", icon: "🪣" },
  { label: "Bedrock RCA Analysis", icon: "🤖" },
  { label: "Persist to DynamoDB", icon: "🗂️" },
  { label: "SNS On-Call Alert", icon: "📣" },
];

const STREAM_MS = 320;

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

function severityClass(sev) {
  const s = String(sev || "P4").toUpperCase();
  return ["P1", "P2", "P3", "P4"].includes(s) ? s.toLowerCase() : "p4";
}

export default function App() {
  const [winterMode, setWinterMode] = useState(true);
  const [result, setResult] = useState(null);
  const [incidents, setIncidents] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [pipelineStep, setPipelineStep] = useState(0);
  const [streamLines, setStreamLines] = useState([]);
  const [streaming, setStreaming] = useState(false);

  const fileInputRef = useRef(null);
  const timersRef = useRef([]);
  const streamTimerRef = useRef(null);
  const streamBufRef = useRef([]);

  const flashToast = useCallback((msg) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2200);
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((t) => window.clearInterval(t));
    timersRef.current = [];
  }, []);

  const loadIncidents = useCallback(async () => {
    try {
      const res = await fetch(API_URL, { method: "GET" });
      const body = await res.json();
      setIncidents(Array.isArray(body.incidents) ? body.incidents : []);
    } catch (e) {
      // History is non-critical for the dashboard; surface quietly.
      setIncidents([]);
    }
  }, []);

  useEffect(() => {
    loadIncidents();
    return () => {
      clearTimers();
      if (streamTimerRef.current) window.clearInterval(streamTimerRef.current);
    };
  }, [loadIncidents, clearTimers]);

  const analyze = useCallback(
    async (source, log) => {
      if (busy || streaming) return;
      setBusy(true);
      setError("");
      setStreamLines([]);
      setPipelineStep(1);

      // Animate steps 2..4 while the AWS pipeline is in flight.
      clearTimers();
      const ticker = window.setInterval(() => {
        setPipelineStep((s) => (s >= 4 ? 4 : s + 1));
      }, 900);
      timersRef.current.push(ticker);

      try {
        const res = await fetch(API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ source, log }),
        });
        const body = await res.json();
        if (!res.ok || body.error) {
          throw new Error(body.error || `AWS API responded ${res.status}`);
        }
        clearTimers();
        setPipelineStep(5);
        setResult(body);
        loadIncidents();
        window.setTimeout(() => setPipelineStep(0), 1600);
      } catch (e) {
        clearTimers();
        setPipelineStep(0);
        setError(e.message || "Failed to reach the LogLens backend.");
      } finally {
        setBusy(false);
      }
    },
    [busy, streaming, clearTimers, loadIncidents]
  );

  const runPreset = useCallback(
    (preset) => {
      if (busy || streaming) return;
      setResult(null);
      setStreamLines([]);
      analyze(preset.source, preset.log);
    },
    [busy, streaming, analyze]
  );

  const stopLiveStream = useCallback(() => {
    if (streamTimerRef.current) window.clearInterval(streamTimerRef.current);
    streamTimerRef.current = null;
    setStreaming(false);
  }, []);

  const startLiveStream = useCallback(() => {
    if (busy || streaming) return;
    setResult(null);
    setError("");
    setStreamLines([]);
    streamBufRef.current = [];
    let idx = 0;
    setStreaming(true);

    streamTimerRef.current = window.setInterval(() => {
      if (idx >= LIVE_STREAM_LINES.length) {
        stopLiveStream();
        const payload = streamBufRef.current.join("\n");
        analyze("live-stream-prod", payload);
        return;
      }
      streamBufRef.current.push(LIVE_STREAM_LINES[idx]);
      const captured = streamBufRef.current.slice();
      setStreamLines(captured);
      idx += 1;
    }, STREAM_MS);
  }, [busy, streaming, stopLiveStream, analyze]);

  const handleUpload = useCallback(
    (event) => {
      const file = event.target.files && event.target.files[0];
      if (!file || busy || streaming) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || "");
        if (text.trim()) analyze(file.name.replace(/\.(log|txt)$/i, ""), text);
      };
      reader.readAsText(file);
      // Allow re-uploading the same file later.
      event.target.value = "";
    },
    [busy, streaming, analyze]
  );

  const exportPostMortem = useCallback(async () => {
    const md = result?.handoff_md || "";
    if (!md) return;
    flashToast((await copyText(md)) ? "GitHub post-mortem copied to clipboard ❄️" : "Copy failed — select manually");
  }, [result, flashToast]);

  const copyPatch = useCallback(async () => {
    const patch = result?.rca?.recommended_fix?.code_or_config || "";
    if (!patch) return;
    flashToast((await copyText(patch)) ? "Recommended patch copied 🛠️" : "Copy failed — select manually");
  }, [result, flashToast]);

  const copyCurl = useCallback(async () => {
    flashToast((await copyText(CURL_ONE_LINER)) ? "curl webhook copied 📋" : "Copy failed — select manually");
  }, [flashToast]);

  const metrics = result?.metrics || {};
  const proof = result?.aws_proof || {};
  const rca = result?.rca || {};
  const verdict = String(rca.sleep_verdict || "");
  const verdictEmoji = /wake|now/i.test(verdict) ? "⏰" : "😴";

  return (
    <div className={`app ${winterMode ? "winter" : ""}`}>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">🔍❄️</span>
          <div>
            <h1>LogLens AI — Winter On-Call Relief</h1>
            <p>Drain-compressed log intelligence that protects your holiday sleep.</p>
          </div>
        </div>
        <div className="topbar-right">
          <span className="badge aws">☁️ AWS ap-southeast-2</span>
          <button
            type="button"
            className={`toggle ${winterMode ? "on" : ""}`}
            onClick={() => setWinterMode((w) => !w)}
            aria-pressed={winterMode}
          >
            {winterMode ? "❄️ Winter Mode ON" : "🌙 Winter Mode OFF"}
          </button>
        </div>
      </header>

      <section className="controls card">
        <div className="controls-row">
          <span className="controls-title">1-Click Winter Outage Presets</span>
          <div className="preset-grid">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className="preset"
                disabled={busy || streaming}
                onClick={() => runPreset(p)}
              >
                <span className="preset-emoji">{p.emoji}</span>
                <span className="preset-name">{p.name}</span>
                <span className="preset-tag">{p.tag}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="controls-row actions">
          <button
            type="button"
            className="btn primary"
            disabled={busy || streaming}
            onClick={startLiveStream}
          >
            ▶ Start Live Stream
          </button>
          {streaming && (
            <button type="button" className="btn ghost" onClick={stopLiveStream}>
              ⏹ Stop Stream
            </button>
          )}
          <button
            type="button"
            className="btn"
            disabled={busy || streaming}
            onClick={() => fileInputRef.current && fileInputRef.current.click()}
          >
            📄 Upload .log / .txt
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".log,.txt,text/plain"
            hidden
            onChange={handleUpload}
          />
        </div>

        <div className="curl-box">
          <div className="curl-head">
            <span>Webhook — one-line ingest</span>
            <button type="button" className="btn small" onClick={copyCurl}>
              Copy curl
            </button>
          </div>
          <code className="curl-line">{CURL_ONE_LINER}</code>
        </div>
      </section>

      <section className="pipeline card">
        <div className="section-title">
          Live AWS Pipeline <span className="hint">POST → Lambda → Drain → S3 → Bedrock → DynamoDB → SNS</span>
        </div>
        <ol className="steps">
          {PIPELINE_STEPS.map((step, i) => {
            const n = i + 1;
            const state = n <= pipelineStep ? "done" : n === pipelineStep + 1 && busy ? "active" : "";
            return (
              <li key={step.label} className={`step ${state}`}>
                <span className="step-icon">{step.icon}</span>
                <span className="step-label">{step.label}</span>
                <span className="step-dot">{n <= pipelineStep ? "✓" : n}</span>
              </li>
            );
          })}
        </ol>
        {busy && <div className="pipeline-note">Analyzing on AWS… bedrock model responding.</div>}
        {error && <div className="error">{error}</div>}
      </section>

      {(streaming || streamLines.length > 0) && (
        <section className="card stream-card">
          <div className="section-title">
            Live Stream <span className="hint">{streamLines.length} lines · {STREAM_MS}ms cadence</span>
          </div>
          <pre className="stream-pre">
            {streamLines.slice(-14).join("\n")}
            {streaming ? "\n▌" : ""}
          </pre>
        </section>
      )}

      <section className="metrics-strip">
        <div className="metric">
          <span className="metric-value">
            {metrics.token_savings_percent != null ? `${metrics.token_savings_percent}%` : "—"}
          </span>
          <span className="metric-label">LLM Tokens Saved</span>
        </div>
        <div className="metric">
          <span className="metric-value">
            {metrics.raw_lines != null
              ? `${metrics.raw_lines} → ${metrics.unique_templates}`
              : "— → —"}
          </span>
          <span className="metric-label">Raw Lines → Unique Templates</span>
        </div>
        <div className="metric">
          <span className="metric-value">
            {metrics.error_count != null ? metrics.error_count : "—"}
          </span>
          <span className="metric-label">Errors Caught</span>
        </div>
        <div className="metric">
          <span className="metric-value">
            {proof.latency_ms != null ? `${proof.latency_ms}ms` : "—"}
          </span>
          <span className="metric-label">End-to-End Latency</span>
        </div>
      </section>

      {!result && !busy && (
        <section className="card empty-state">
          <h2>Ready when you are ☕</h2>
          <p>
            Fire a winter outage preset, start the live stream, or upload a log file.
            LogLens compresses with Drain, runs RCA on Bedrock, and returns a sleep
            verdict before your cocoa cools.
          </p>
        </section>
      )}

      {result && (
        <section className="result-grid">
          <article className="card verdict-card">
            <div className="card-head">
              <h2>{verdictEmoji} Winter On-Call Sleep Verdict</h2>
              <span className={`sev-chip ${severityClass(rca.severity)}`}>
                {rca.severity || "P4"}
              </span>
            </div>
            <div className="verdict-text">{rca.sleep_verdict || "—"}</div>
            <p className="verdict-reason">{rca.sleep_reason}</p>
            <div className="kv">
              <span className="kv-key">Incident</span>
              <span className="kv-val">{result.incidentId || "—"}</span>
              <span className="kv-key">Title</span>
              <span className="kv-val">{rca.title || "—"}</span>
              <span className="kv-key">Root Cause</span>
              <span className="kv-val">{rca.root_cause || "—"}</span>
            </div>
            <button type="button" className="btn primary wide" onClick={exportPostMortem}>
              📤 Export GitHub Post-Mortem (copy handoff_md)
            </button>
          </article>

          <article className="card graph-card">
            <div className="card-head">
              <h2>🧭 Causal Fault-Timeline Graph</h2>
              <span className="hint">drag nodes · pan · zoom</span>
            </div>
            <CausalGraph chain={rca.causal_chain} />
            <div className="legend">
              <span className="lg trigger">Trigger</span>
              <span className="lg cascade">Cascade</span>
              <span className="lg rootcause">Root Cause</span>
              <span className="lg impact">Impact</span>
            </div>
          </article>

          <article className="card fix-card">
            <div className="card-head">
              <h2>🛠️ Recommended Fix</h2>
            </div>
            <h3 className="fix-title">{rca.recommended_fix?.title || "No fix suggested"}</h3>
            <pre className="patch">{rca.recommended_fix?.code_or_config || ""}</pre>
            <p className="verify">
              <strong>Verify:</strong> {rca.recommended_fix?.verification_step || "—"}
            </p>
            <button type="button" className="btn primary wide" onClick={copyPatch}>
              ⧉ Copy Patch
            </button>
          </article>

          <article className="card proof-card">
            <div className="card-head">
              <h2>☁️ Live AWS Pipeline Proof</h2>
              <span className="badge aws small">ap-southeast-2</span>
            </div>
            <div className="kv">
              <span className="kv-key">Region</span>
              <span className="kv-val">{proof.region || "—"}</span>
              <span className="kv-key">Bedrock model</span>
              <span className="kv-val mono">{proof.bedrock_model || "—"}</span>
              <span className="kv-key">S3 bucket</span>
              <span className="kv-val mono">{proof.s3_bucket || "—"}</span>
              <span className="kv-key">S3 key</span>
              <span className="kv-val mono">{proof.s3_key || "—"}</span>
              <span className="kv-key">DynamoDB table</span>
              <span className="kv-val mono">{proof.dynamodb_table || "—"}</span>
              <span className="kv-key">SNS alert sent</span>
              <span className="kv-val">{String(proof.sns_alert_sent) === "true" ? "✅ Yes" : "— No"}</span>
              <span className="kv-key">Incident ID</span>
              <span className="kv-val mono">{result.incidentId || "—"}</span>
              <span className="kv-key">Latency</span>
              <span className="kv-val">{proof.latency_ms != null ? `${proof.latency_ms} ms` : "—"}</span>
              {proof.dynamodb_warning && (
                <>
                  <span className="kv-key">DynamoDB note</span>
                  <span className="kv-val mono warn">{proof.dynamodb_warning}</span>
                </>
              )}
            </div>
            {Array.isArray(metrics.top_templates) && metrics.top_templates.length > 0 && (
              <details className="templates">
                <summary>Drain top templates ({metrics.top_templates.length})</summary>
                <pre className="patch">{metrics.top_templates
                  .map((t) => `[x${t.count}] ${t.template}`)
                  .join("\n")}</pre>
              </details>
            )}
          </article>
        </section>
      )}

      <section className="card incidents-card">
        <div className="card-head">
          <h2>🕘 Recent Incidents</h2>
          <button type="button" className="btn small" onClick={loadIncidents}>
            ⟳ Refresh
          </button>
        </div>
        {incidents.length === 0 && (
          <p className="hint">No incidents loaded yet from DynamoDB.</p>
        )}
        <ul className="incident-list">
          {incidents.map((inc) => (
            <li key={inc.incidentId || inc.created_at}>
              <button
                type="button"
                className={`incident ${
                  result && result.incidentId === inc.incidentId ? "selected" : ""
                }`}
                onClick={() => setResult(inc)}
              >
                <span className={`sev-chip ${severityClass(inc.rca?.severity)}`}>
                  {inc.rca?.severity || "P4"}
                </span>
                <span className="incident-title">{inc.rca?.title || inc.source || "Untitled"}</span>
                <span className="incident-meta">
                  {inc.incidentId} · {inc.source} · {inc.created_at}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <footer className="footer">
        LogLens AI · Drain compression → Amazon Bedrock RCA · ap-southeast-2 ·
        built for quiet winter nights.
      </footer>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
