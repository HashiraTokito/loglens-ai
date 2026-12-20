// main.jsx — LogLens AI production-safe React bootstrap.
// The mount path is wrapped so that ANY silent production failure (a render
// error, an empty root, a missing container) becomes a visible diagnostic banner
// instead of a blank dark screen with zero console output.

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";

function showFatal(message) {
  try {
    const el = document.createElement("div");
    el.setAttribute(
      "style",
      [
        "position:fixed",
        "left:0",
        "right:0",
        "bottom:0",
        "z-index:99999",
        "background:#2a1113",
        "color:#ffd9dc",
        "padding:10px 14px",
        "font:13px/1.4 ui-monospace,Consolas,monospace",
        "white-space:pre-wrap",
        "word-break:break-word",
      ].join(";")
    );
    el.textContent = `LogLens AI failed to mount: ${message}`;
    document.body.appendChild(el);
  } catch {
    // Last resort — nothing else to do in a broken DOM.
  }
}

const bootstrap = () => {
  const container = document.getElementById("root");
  if (!container) {
    showFatal("#root container is missing from index.html.");
    return;
  }

  try {
    const root = createRoot(container);
    root.render(
      <StrictMode>
        <App />
      </StrictMode>
    );

    // Watchdog: if React committed nothing into #root shortly after mount,
    // surface it visibly (dev tools / remote console may be unavailable).
    window.setTimeout(() => {
      if (container.childElementCount === 0) {
        showFatal("React committed an empty root — no UI was rendered.");
      }
    }, 2500);
  } catch (err) {
    showFatal((err && (err.stack || err.message)) || String(err));
    throw err;
  }
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootstrap, { once: true });
} else {
  bootstrap();
}
