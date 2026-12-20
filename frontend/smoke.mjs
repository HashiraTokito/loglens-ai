// frontend/smoke.mjs — headless render verification for the PRODUCTION bundle
// in dist/. Executes the built bundle inside jsdom (with rAF and a canvas-2D
// stub) and asserts that React mounts the full LogLens UI into #root.
//
// Usage:
//   npm run build
//   node smoke.mjs
//
// Requires the dev-only helper jsdom (installed with --no-save):
//   npm i --no-save jsdom

import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { JSDOM } from "jsdom";

const distDir = resolve(process.cwd(), "dist");
const html = readFileSync(resolve(distDir, "index.html"), "utf8");
const bundleName = readdirSync(distDir).find((f) => /^bundle\..*\.js$/.test(f));
if (!bundleName) {
  console.error("SMOKE FAIL: no bundle.*.js found in dist/");
  process.exit(1);
}
const bundleSrc = readFileSync(resolve(distDir, bundleName), "utf8");

const hasScriptTag = /<script[^>]+src=["']?\/bundle\.[0-9a-f]+\.js["']?[^>]*><\/script>/.test(html);
const hasRootDiv = /<div\s+id=["']?root["']?><\/div>/.test(html);
if (!hasScriptTag || !hasRootDiv) {
  console.error("SMOKE FAIL: index.html missing root div or bundle script tag");
  process.exit(1);
}
if (bundleSrc.includes("jsxDEV") || bundleSrc.includes("jsx-dev-runtime")) {
  console.error("SMOKE FAIL: dev JSX runtime leaked into production bundle");
  process.exit(1);
}

// Canvas 2D stub: jsdom has no canvas package, so stand in a permissive ctx so
// the WinterAtmosphere backdrop can run inside the headless DOM.
const gradientStub = { addColorStop() {} };
const ctxStub = new Proxy(
  { canvas: null },
  {
    get(target, prop) {
      if (prop === "createLinearGradient" || prop === "createRadialGradient") {
        return () => gradientStub;
      }
      if (typeof prop === "string" && !(prop in target)) {
        return () => undefined;
      }
      return target[prop];
    },
    set(target, prop, value) {
      target[prop] = value;
      return true;
    },
  }
);

const dom = new JSDOM(
  `<!doctype html><html><head></head><body><div id="root"></div></body></html>`,
  {
    url: "https://loglens-ai.amplify.app/",
    runScripts: "outside-only",
    pretendToBeVisual: true, // provides requestAnimationFrame
  }
);

const { window } = dom;

window.HTMLCanvasElement.prototype.getContext = function getContext() {
  return ctxStub;
};
window.scrollTo = () => {};
window.fetch = () =>
  Promise.resolve({ ok: true, json: () => Promise.resolve({ incidents: [] }) });

try {
  window.eval(bundleSrc);
} catch (err) {
  console.error("SMOKE FAIL: bundle threw during evaluation:", err && err.stack);
  process.exit(1);
}

const REQUIRED_MARKERS = [
  "Silence 2 AM Winter Outages",
  "Launch Command Center",
  "LogLens Command Center",
  "AWS Architecture",
  "Recent Incidents",
];

window.setTimeout(() => {
  const root = window.document.getElementById("root");
  const bodyText = window.document.body.textContent || "";
  const failures = [];
  if (!root || root.childElementCount === 0) failures.push("#root has no children (empty root)");
  if (!window.document.querySelector(".hero")) failures.push("hero element missing");
  if (!window.document.querySelector(".winter-atmosphere")) failures.push("ambient canvas missing");
  if (!window.document.querySelector("#command-center")) failures.push("#command-center missing");
  if (!window.document.querySelector("#architecture")) failures.push("#architecture missing");
  for (const marker of REQUIRED_MARKERS) {
    if (!bodyText.includes(marker)) failures.push(`missing UI text: ${marker}`);
  }
  if (bodyText.includes("failed to mount")) failures.push("mount watchdog banner appeared");

  if (failures.length) {
    console.error("SMOKE FAIL:\n  - " + failures.join("\n  - "));
    process.exit(1);
  }
  console.log(
    `SMOKE PASS: production bundle ${bundleName} rendered the full UI ` +
      `(#root children: ${root.childElementCount}; hero, canvas, command center, architecture, incidents all present).`
  );
  process.exit(0);
}, 1500);
