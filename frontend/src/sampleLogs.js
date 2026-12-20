// sampleLogs.js — LogLens AI demo corpus
// Winter / holiday outage presets + live-stream simulation lines.
// Every preset is built from a small set of repeated message shapes whose only
// variation is in timestamps / ids / IPs / numbers — exactly the noise Drain-style
// masking collapses into "<TIMESTAMP> <ID> <IP> <METRIC>" tokens, which keeps
// unique template counts low and LLM token savings in the 70-85% range.

const pad = (n) => String(n).padStart(2, "0");

const stamp = (day, idx) => {
  const total = 9 * 3600 + idx * 41;
  const h = Math.floor(total / 3600) % 24;
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ms = (idx * 137) % 1000;
  return `${day}T${pad(h)}:${pad(m)}:${pad(s)}.${String(ms).padStart(3, "0")}Z`;
};

const hex = (i) => (0x5eed0000 + i * 7331).toString(16);
const ip = (i) => `${100 + (i % 40)}.${(i * 13) % 250}.${(i * 29) % 250}.${(i * 7) % 250}`;

const line = (day, idx, level, svc, msg) =>
  `${stamp(day, idx)} ${level.padEnd(5)} [${svc}] ${msg}`;

// ---------------------------------------------------------------- Preset 1
// Christmas Flash-Sale DB Pool Exhaustion
function christmasFlashSaleDb() {
  const day = "2026-12-25";
  const L = [];
  let i = 0;
  const add = (n, level, svc, msg) => {
    for (let k = 0; k < n; k += 1) L.push(line(day, i++, level, svc, msg));
  };

  add(6, "INFO", "checkout-service", `flash-sale checkout request received trace=trace-${hex(i)} ip=${ip(i)} cohort=gift-2026`);
  add(4, "INFO", "checkout-db", "acquired connection from hikari pool active=12 idle=8 waitMs=2");
  add(4, "WARN", "checkout-db", "db pool usage at 92 percent queueing checkout threads queueDepth=48");
  add(5, "WARN", "checkout-db", "connection wait exceeded 5000ms poolStatus=exhausted waiters=130");
  add(6, "ERROR", "checkout-service", `checkout failed to acquire JDBC connection PoolTimeoutException after 8000ms trace=trace-${hex(i)}`);
  add(4, "ERROR", "api-gateway", `upstream inventory-service refused connection after 3 retries requestId=req-${hex(i)} status=503`);
  add(3, "WARN", "gift-cache", "redis latency 840ms on gift-inventory keys sampled=200");
  add(5, "ERROR", "api-gateway", `502 Bad Gateway returned to client for /api/checkout requestId=req-${hex(i)}`);
  add(3, "ERROR", "payments", `payment rollback executed txn=txn-${hex(i)} status=aborted reason=pool-wait`);
  add(2, "INFO", "edge-lb", "flash-sale traffic surge observed 18000 requests per second region=ap-southeast-2");
  add(3, "ERROR", "healthcheck", "probe failed db pool exhausted service marked unavailable pod=pod-7742aa");
  add(2, "WARN", "deploy-controller", "autoscaler adding 4 replicas for checkout-service to absorb load");
  return L.join("\n");
}

// ---------------------------------------------------------------- Preset 2
// Winter Fog Travel 502 Storm (July = winter in ap-southeast-2)
function winterFogTravel502() {
  const day = "2026-07-14";
  const L = [];
  let i = 0;
  const add = (n, level, svc, msg) => {
    for (let k = 0; k < n; k += 1) L.push(line(day, i++, level, svc, msg));
  };

  add(6, "INFO", "flight-search", `search request received trace=trace-${hex(i)} origin=SYD dest=MEL cabin=economy`);
  add(4, "INFO", "gds-client", "calling provider amadeus-fog endpoint api.bookings.example session reused");
  add(4, "WARN", "gds-client", "provider latency above baseline 9400ms visibility advisory fog-17");
  add(5, "ERROR", "gds-client", `provider request failed socket timeout after 10000ms attempt=2 trace=trace-${hex(i)}`);
  add(3, "WARN", "resilience4j", "circuit breaker half-open retry budget raised to 6 per request");
  add(6, "ERROR", "api-gateway", `502 Bad Gateway served to traveller after provider failure requestId=req-${hex(i)}`);
  add(3, "WARN", "search-queue", "fare search backlog depth 4200 jobs older than 30 seconds");
  add(4, "ERROR", "fare-cache", "fare cache stale older than 600s serving degraded placeholder results");
  add(2, "INFO", "ops-bot", "winter fog advisory active airline schedule waivers issued for SYD hub");
  add(4, "ERROR", "sso-bridge", `session token refresh failed against provider SSO status=503 trace=trace-${hex(i)}`);
  add(2, "WARN", "billing", "ancillary upsell conversion down 14 percent during outage window");
  add(3, "ERROR", "synthetic-probe", "search probe failed expected 200 got 502 region probe=syd-1");
  return L.join("\n");
}

// ---------------------------------------------------------------- Preset 3
// New Year Midnight Java OOM
function newYearMidnightOom() {
  const day = "2027-01-01";
  const L = [];
  let i = 0;
  const add = (n, level, svc, msg) => {
    for (let k = 0; k < n; k += 1) L.push(line(day, i++, level, svc, msg));
  };

  add(4, "INFO", "settlement-batch", "new year midnight settlement batch started cohort records=480000");
  add(5, "INFO", "jvm-gc", "young collection completed duration=240ms heapUsed=61%");
  add(4, "WARN", "jvm-gc", "gc overhead rising old-gen collection frequency heapUsed=88%");
  add(4, "WARN", "memory", "heap usage above watermark allocated=31GB max=32GB threads=640");
  add(3, "ERROR", "settlement-batch", `java.lang.OutOfMemoryError: Java heap space in aggregator txn=txn-${hex(i)}`);
  add(3, "ERROR", "settlement-batch", "at com.loglens.settlement.Aggregator.accumulate(Aggregator.java:214)");
  add(3, "ERROR", "settlement-batch", "at com.loglens.settlement.BatchRunner.process(BatchRunner.java:88)");
  add(3, "ERROR", "settlement-batch", "at com.loglens.settlement.MidnightJob.main(MidnightJob.java:31)");
  add(4, "ERROR", "settlement-batch", "record dropped from settlement queue queueSize=9000 overflow=true");
  add(3, "ERROR", "k8s-kubelet", "container terminated reason=OOMKilled exitCode=137 pod=pod-1123ab restartCount=4");
  add(4, "WARN", "order-api", "response latency degraded p99=9400ms threadpool blocked waiting heap");
  add(2, "INFO", "ops-bot", "on-call page issued for midnight settlement failure window");
  add(3, "ERROR", "healthcheck", "readiness probe failed connection refused port=8080 service=settlement");
  add(2, "WARN", "queue-metrics", "dead-letter topic settlement-dlq depth=3200 messages");
  add(3, "ERROR", "payments-ledger", `settlement transaction rolled back txn=txn-${hex(i)} reason=heap exhaustion`);
  return L.join("\n");
}

// ---------------------------------------------------------------- Preset 4
// Healthy Traffic — zero WARN/ERROR tokens, triggers the $0 AI skip path
function healthyTraffic() {
  const day = "2026-12-26";
  const L = [];
  let i = 0;
  const add = (n, level, svc, msg) => {
    for (let k = 0; k < n; k += 1) L.push(line(day, i++, level, svc, msg));
  };

  add(8, "INFO", "edge-lb", `GET / returned 200 in 84ms trace=trace-${hex(i)} ip=${ip(i)}`);
  add(6, "INFO", "cart-service", "cart hydrated from cache in 12ms hitRate=high keys=2400");
  add(6, "INFO", "catalog-db", "query completed pool active=6 idle=24 waitMs=3 connections=healthy");
  add(5, "INFO", "payments", "payment authorized amount masked currency=AUD latency=210ms");
  add(2, "INFO", "scheduler", "nightly gift-delivery digest queued jobs=1 cron=0430");
  add(5, "INFO", "gift-cache", "redis latency 4ms keys=12000 hitRatio=98%");
  add(4, "INFO", "observability", "latency p99=180ms availability steady across all probes");
  add(2, "INFO", "edge-lb", "healthy traffic steady across ap-southeast-2 region nodes=9");
  return L.join("\n");
}

export const PRESETS = [
  {
    id: "christmas-db-pool",
    name: "Christmas Flash-Sale DB Pool Exhaustion",
    emoji: "🎄",
    source: "checkout-service",
    tag: "P1 · Pool Exhaustion",
    log: christmasFlashSaleDb(),
  },
  {
    id: "winter-fog-502",
    name: "Winter Fog Travel 502 Storm",
    emoji: "🌫️",
    source: "flight-search",
    tag: "P2 · Upstream 502s",
    log: winterFogTravel502(),
  },
  {
    id: "newyear-oom",
    name: "New Year Midnight Java OOM",
    emoji: "🎆",
    source: "settlement-batch",
    tag: "P1 · OOMKilled",
    log: newYearMidnightOom(),
  },
  {
    id: "healthy-traffic",
    name: "Healthy Traffic ($0 AI Skip)",
    emoji: "✅",
    source: "storefront-prod",
    tag: "P4 · Healthy",
    log: healthyTraffic(),
  },
];

// ---------------------------------------------------------------- Live stream
// Boxing-Day snowstorm: escalates INFO -> WARN -> ERROR so the stream ends on a
// P1 checkout outage (db pool exhaustion behind the 502s) that wakes on-call.
export const LIVE_STREAM_LINES = (() => {
  const day = "2026-12-26";
  const L = [];
  let i = 0;
  const add = (n, level, svc, msg) => {
    for (let k = 0; k < n; k += 1) L.push(line(day, i++, level, svc, msg));
  };

  add(5, "INFO", "edge-lb", `GET /api/checkout returned 200 in 96ms trace=trace-${hex(i)} ip=${ip(i)}`);
  add(3, "INFO", "ops-bot", "boxing-day snowstorm traffic ramp gift redeems climbing qps=4200");
  add(4, "INFO", "checkout-db", "acquired connection from pool active=14 idle=6 waitMs=4");
  add(4, "WARN", "checkout-db", "db pool usage at 87 percent queueing checkout threads queueDepth=36");
  add(3, "WARN", "gift-cache", "redis latency 620ms on inventory keys sampled=180");
  add(4, "WARN", "checkout-db", "connection wait exceeded 5000ms poolStatus=exhausted waiters=118");
  add(5, "ERROR", "checkout-service", `checkout failed to acquire JDBC connection PoolTimeoutException after 8000ms trace=trace-${hex(i)}`);
  add(4, "ERROR", "api-gateway", `502 Bad Gateway returned to client for /api/checkout requestId=req-${hex(i)}`);
  add(3, "ERROR", "payments", `payment rollback executed txn=txn-${hex(i)} status=aborted reason=pool-wait`);
  add(3, "ERROR", "healthcheck", "probe failed db pool exhausted service marked unavailable pod=pod-9182cc");
  return L;
})();

export default { PRESETS, LIVE_STREAM_LINES };
