// App.jsx — LogLens AI — Winter On-Call Relief
// One continuous-scroll professional site (#welcome -> #command-center ->
// #architecture -> Recent Incidents) over the live AWS API Gateway integration
// in ap-southeast-2 (Drain -> S3 -> Bedrock RCA -> DynamoDB -> SNS), with a
// scroll-reveal animations, a scroll-progress bar, and a scroll-driven ambient
// canvas that cross-fades from star-snowfall into warm winter fire.

import { useCallback, useEffect, useRef, useState } from "react";
import CausalGraph from "./CausalGraph";
import WinterAtmosphere from "./components/WinterAtmosphere";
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

const FEATURES = [
  {
    icon: "🧊",
    title: "Drain Log Compression",
    desc: "Thousands of raw winter-outage lines collapse into a handful of reusable templates, cutting LLM prompt tokens by 70-85%.",
  },
  {
    icon: "🤖",
    title: "Amazon Bedrock Nova RCA",
    desc: "The compressed templates go straight to Bedrock, which returns severity, root cause, and a verified fix path in seconds.",
  },
  {
    icon: "🧭",
    title: "Interactive Causal Fault-Timeline",
    desc: "Every incident renders as an animated Trigger -> Cascade -> Root Cause -> Impact graph you can drag, pan, and zoom.",
  },
  {
    icon: "😴",
    title: "Winter On-Call Sleep Verdict",
    desc: "A warm, honest verdict: wake now or defer until morning, with the reasoning and SNS escalation already handled.",
  },
  {
    icon: "📣",
    title: "Live Webhook + SNS Alerts",
    desc: "One-line curl ingest plus automatic P1/P2 email alerts, with full S3, DynamoDB, and latency proof attached to each run.",
  },
];

const ARCH_ROWS = [
  {
    lane: "edge",
    nodes: [
      {
        icon: "🏠",
        title: "AWS Amplify Hosting",
        desc: "Serves the LogLens React console globally with CI builds from the frontend/ directory.",
      },
      {
        icon: "🛡️",
        title: "Amazon API Gateway",
        desc: "Single regional endpoint (POST analyze + GET incidents) with CORS enabled for the browser console.",
      },
    ],
  },
  {
    lane: "compute",
    nodes: [
      {
        icon: "⚡",
        title: "Lambda — LogLensBackend",
        desc: "Orchestrates the whole incident pipeline; warm start target under five seconds end-to-end.",
      },
      {
        icon: "🧊",
        title: "Drain Parser (in-Lambda)",
        desc: "Masks timestamps, ids, IPs, and metrics into <*> tokens, then groups lines into unique templates.",
      },
    ],
  },
  {
    lane: "intelligence",
    nodes: [
      {
        icon: "🪣",
        title: "Amazon S3",
        desc: "Archives the raw incident log to incidents/<incidentId>.log for audit and replay.",
      },
      {
        icon: "🤖",
        title: "Amazon Bedrock (Nova)",
        desc: "Receives only the compressed templates and returns the structured RCA JSON + sleep verdict.",
      },
    ],
  },
  {
    lane: "memory",
    nodes: [
      {
        icon: "🗂️",
        title: "Amazon DynamoDB",
        desc: "Persists the full incident record (metrics, RCA, handoff, AWS proof) for the Recent Incidents feed.",
      },
      {
        icon: "📣",
        title: "Amazon SNS",
        desc: "Publishes on-call email alerts automatically for P1/P2 outages so nobody misses a page.",
      },
    ],
  },
];

const STREAM_MS = 320;

const NAV_SECTIONS = [
  { id: "welcome", label: "Welcome" },
  { id: "command-center", label: "Command Center" },
  { id: "architecture", label: "AWS Architecture" },
];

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
  // Ambient mode: scroll-driven auto mode + optional manual override.
  const [autoMode, setAutoMode] = useState("snow");
  const [modeOverride, setModeOverride] = useState(null);
  const atmo = modeOverride || autoMode;

  const progressBarRef = useRef(null);
  const lastAutoModeRef = useRef("snow");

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

  /* -------------------------------------------- scroll-driven UI state (zero React re-renders on scroll) */
  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        ticking = false;
        const doc = document.documentElement;
        const max = doc.scrollHeight - window.innerHeight;
        const pct = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
        if (progressBarRef.current) {
          progressBarRef.current.style.transform = `scaleX(${pct})`;
        }

        // Cross-fade snow -> fire only when crossing the section boundary.
        const cc = document.getElementById("command-center");
        const nextMode = cc
          ? (cc.getBoundingClientRect().top < window.innerHeight * 0.45 ? "fire" : "snow")
          : (window.scrollY > window.innerHeight * 0.5 ? "fire" : "snow");
        if (nextMode !== lastAutoModeRef.current) {
          lastAutoModeRef.current = nextMode;
          setAutoMode(nextMode);
        }
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  /* -------------------------------------------- scroll-reveal animations */
  useEffect(() => {
    // Arm the hidden reveal state ONLY now that the observer is about to run,
    // and guarantee the hero never depends on it (hero has no data-reveal).
    const root = document.documentElement;
    root.classList.add("reveal-on");
    const els = Array.from(document.querySelectorAll("[data-reveal]"));
    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("revealed"));
      return () => root.classList.remove("reveal-on");
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("revealed");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
    );
    els.forEach((el) => io.observe(el));
    return () => {
      io.disconnect();
      root.classList.remove("reveal-on");
    };
    // Re-run only when new result/incident cards mount (not on every streamed
    // log line) so the observer is not torn down and rebuilt mid-animation.
  }, [incidents.length, result]);

  const scrollToSection = useCallback((id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const launchCommandCenter = useCallback(() => {
    scrollToSection("command-center");
  }, [scrollToSection]);

  const flashToast = useCallback((msg) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2200);
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((t) => window.clearInterval(t));
    timersRef.current = [];
  }, []);

  /* -------------------------------------------- AWS integration (live) */
  const loadIncidents = useCallback(async () => {
    try {
      const res = await fetch(API_URL, { method: "GET" });
      const body = await res.json();
      setIncidents(Array.isArray(body.incidents) ? body.incidents : []);
    } catch {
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
      scrollToSection("command-center");
      analyze(preset.source, preset.log);
    },
    [busy, streaming, analyze, scrollToSection]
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
        if (text.trim()) {
          scrollToSection("command-center");
          analyze(file.name.replace(/\.(log|txt)$/i, ""), text);
        }
      };
      reader.readAsText(file);
      event.target.value = "";
    },
    [busy, streaming, analyze, scrollToSection]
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

  const openIncident = useCallback(
    (inc) => {
      setResult(inc);
      scrollToSection("command-center");
    },
    [scrollToSection]
  );

  const metrics = result?.metrics || {};
  const proof = result?.aws_proof || {};
  const rca = result?.rca || {};
  const verdict = String(rca.sleep_verdict || "");
  const verdictEmoji = /wake|now/i.test(verdict) ? "⏰" : "😴";

  return (
    <div className={`app theme-${atmo}`}>
      <WinterAtmosphere mode={atmo} />

      <div
        ref={progressBarRef}
        className="scroll-progress"
        style={{ width: "100%", transform: "scaleX(0)", transformOrigin: "left center", willChange: "transform" }}
        aria-hidden="true"
      />

      <nav className="navbar glass">
        <button
          type="button"
          className="brand"
          onClick={() => scrollToSection("welcome")}
        >
          <span className="brand-mark">{atmo === "fire" ? "🔥" : "🔍"}</span>
          <span className="brand-name">
            LogLens<span className="brand-accent"> AI</span>
          </span>
        </button>
        <div className="nav-tabs">
          {NAV_SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              className="nav-tab"
              onClick={() => scrollToSection(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="nav-right">
          <div className="atmo-switch" role="group" aria-label="Ambient theme override">
            <button
              type="button"
              className={`atmo-btn ${atmo === "snow" ? "on" : ""}`}
              onClick={() => setModeOverride("snow")}
              aria-pressed={atmo === "snow"}
              title="Force star-snowfall ambience"
            >
              ❄️
            </button>
            <button
              type="button"
              className={`atmo-btn auto ${modeOverride === null ? "on" : ""}`}
              onClick={() => setModeOverride(null)}
              aria-pressed={modeOverride === null}
              title="Follow scroll automatically"
            >
              ⤓ Auto
            </button>
            <button
              type="button"
              className={`atmo-btn ${atmo === "fire" ? "on" : ""}`}
              onClick={() => setModeOverride("fire")}
              aria-pressed={atmo === "fire"}
              title="Force winter fire ambience"
            >
              🔥
            </button>
          </div>
          <span className="badge aws small">☁️ ap-southeast-2</span>
        </div>
      </nav>

      {/* ------------------------------------------------ Welcome section */}
      <section id="welcome" className="page-section">
        <div className="view-welcome">
          {/* Hero is intentionally NOT data-reveal: it must be visible on first paint. */}
          <section className="hero glass">
            <span className="hero-eyebrow">❄️ Winter On-Call Relief · Serverless SaaS</span>
            <h1 className="hero-title">
              <span className="gradient-text">
                Silence 2 AM Winter Outages Before Your Cocoa Cools
              </span>
            </h1>
            <p className="hero-sub">
              LogLens AI compresses raw winter-outage logs with Drain, runs
              root-cause analysis on Amazon Bedrock, and returns a sleep verdict
              with copy-paste fixes, full AWS proof, and automatic SNS escalation.
            </p>
            <div className="hero-pills">
              <span className="pill">📉 70–85% LLM Token Savings</span>
              <span className="pill">☁️ 7 AWS Services</span>
              <span className="pill">⚡ &lt;5s Root-Cause Analysis</span>
            </div>
            <button type="button" className="cta-glow" onClick={launchCommandCenter}>
              Launch Command Center →
            </button>
            <div className="hero-endpoint mono">{API_URL}</div>
          </section>

          <section className="feature-grid">
            {FEATURES.map((f) => (
              <article key={f.title} className="feature-card glass" data-reveal="glow">
                <span className="feature-icon">{f.icon}</span>
                <h3>{f.title}</h3>
                <p>{f.desc}</p>
              </article>
            ))}
          </section>

          <footer className="welcome-foot">
            POST analyzes any log stream · GET streams your DynamoDB incident
            history · every run archived to S3 with proof · scroll down for the
            live Command Center.
          </footer>
        </div>
      </section>

      {/* ------------------------------------------------ Command Center */}
      <section id="command-center" className="page-section">
        <header className="dash-head glass" data-reveal>
          <div className="brand">
            <span className="brand-mark">🔥</span>
            <div>
              <h1>LogLens Command Center</h1>
              <p>Drain-compressed log intelligence that protects your winter sleep.</p>
            </div>
          </div>
          <div className="dash-head-right">
            <span className="badge aws">☁️ AWS ap-southeast-2 · Live</span>
          </div>
        </header>

        <section className="controls card glass" data-reveal="slide-left">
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

        <section className="pipeline card glass" data-reveal="slide-right">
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
          <section className="card glass stream-card" data-reveal>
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
          <div className="metric glass" data-reveal>
            <span className="metric-value">
              {metrics.token_savings_percent != null ? `${metrics.token_savings_percent}%` : "—"}
            </span>
            <span className="metric-label">LLM Tokens Saved</span>
          </div>
          <div className="metric glass" data-reveal>
            <span className="metric-value">
              {metrics.raw_lines != null
                ? `${metrics.raw_lines} → ${metrics.unique_templates}`
                : "— → —"}
            </span>
            <span className="metric-label">Raw Lines → Unique Templates</span>
          </div>
          <div className="metric glass" data-reveal>
            <span className="metric-value">
              {metrics.error_count != null ? metrics.error_count : "—"}
            </span>
            <span className="metric-label">Errors Caught</span>
          </div>
          <div className="metric glass" data-reveal>
            <span className="metric-value">
              {proof.latency_ms != null ? `${proof.latency_ms}ms` : "—"}
            </span>
            <span className="metric-label">End-to-End Latency</span>
          </div>
        </section>

        {!result && !busy && (
          <section className="card glass empty-state" data-reveal>
            <h2>Ready when you are ☕</h2>
            <p>
              Fire a winter outage preset, start the live stream, or upload a log
              file. LogLens compresses with Drain, runs RCA on Bedrock, and
              returns a sleep verdict before your cocoa cools.
            </p>
          </section>
        )}

        {result && (
          <>
            {/* Full-width causal timeline — never overlaps neighbouring cards. */}
            <section className="card glass graph-card graph-full" data-reveal="glow">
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
            </section>

            <section className="result-grid">
              <article className="card glass verdict-card" data-reveal>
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

              <article className="card glass fix-card" data-reveal>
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

              <article className="card glass proof-card" data-reveal>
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
          </>
        )}
      </section>

      {/* ------------------------------------------------ AWS Architecture */}
      <section id="architecture" className="page-section">
        <div className="view-architecture">
          <header className="arch-head glass" data-reveal>
            <h2>AWS Architecture — ap-southeast-2</h2>
            <p>
              One regional, event-driven pipeline: every POST flows through Drain
              compression, Bedrock inference, and durable AWS persistence before the
              verdict ever reaches your screen.
            </p>
          </header>

          <div className="arch-flow">
            {ARCH_ROWS.map((row, ri) => (
              <div key={row.lane} className="arch-lane">
                <div className="arch-nodes">
                  {row.nodes.map((n) => (
                    <article key={n.title} className="arch-node glass" data-reveal="slide-left">
                      <span className="arch-icon">{n.icon}</span>
                      <div>
                        <h3>{n.title}</h3>
                        <p>{n.desc}</p>
                      </div>
                    </article>
                  ))}
                </div>
                {ri < ARCH_ROWS.length - 1 && (
                  <div className="arch-arrow" aria-hidden="true">↓</div>
                )}
              </div>
            ))}
          </div>

          <section className="card glass arch-endpoint" data-reveal="glow">
            <div className="card-head">
              <h2>🛡️ Live Endpoint</h2>
              <span className="badge aws small">API Gateway · REST</span>
            </div>
            <p className="arch-url mono">{API_URL}</p>
            <div className="kv">
              <span className="kv-key">POST</span>
              <span className="kv-val">{`{ source, log } → incident record (metrics, rca, handoff_md, aws_proof)`}</span>
              <span className="kv-key">GET</span>
              <span className="kv-val">{`{ incidents: [...] } — recent DynamoDB history`}</span>
              <span className="kv-key">Healthy logs</span>
              <span className="kv-val">Bedrock invocation skipped — $0.00 AI spend</span>
            </div>
          </section>
        </div>
      </section>

      {/* ------------------------------------------------ Recent Incidents */}
      <section className="page-section incidents-section">
        <section className="card glass incidents-card" data-reveal>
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
                  onClick={() => openIncident(inc)}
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
      </section>

      <footer className="footer">
        LogLens AI · Drain compression → Amazon Bedrock RCA · ap-southeast-2 ·
        built for quiet winter nights.
      </footer>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
