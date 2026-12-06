/**
 * Static Cloudflare Worker bundle assets for the phone remote shell.
 * Populated and kept in sync with `stage-server/public/` in Task 5.
 * Zero Node-only imports so this runs cleanly in Cloudflare Workers.
 */

export const REMOTE_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Santa's Workplace Live</title>
  <link rel="stylesheet" href="/shell.css">
</head>
<body>
  <main id="app" class="stage-shell" data-stage-shell="ready">
    <header class="stage-shell__header">
      <h1>Santa's Workplace Live</h1>
      <p id="stage-status" role="status">Connecting to the North Pole stage...</p>
    </header>
    <section id="stage-remote-root" aria-live="polite"></section>
  </main>
  <script src="/shell.js"></script>
</body>
</html>
`;

export const REMOTE_CSS = `:root {
  color-scheme: dark;
  --stage-bg: #07111e;
  --stage-surface: #102033;
  --stage-ink: #f8fafc;
  --stage-muted: #94a3b8;
  --stage-accent: #38bdf8;
  --stage-border: #1e3a5f;
}

* {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  padding: 0;
  min-height: 100%;
  background: var(--stage-bg);
  color: var(--stage-ink);
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

.stage-shell {
  max-width: 520px;
  margin: 0 auto;
  padding: 16px;
}

.stage-shell__header {
  padding: 14px 16px;
  background: var(--stage-surface);
  border: 1px solid var(--stage-border);
  border-radius: 12px;
}

.stage-shell__header h1 {
  margin: 0 0 6px;
  font-size: 1.125rem;
}

.stage-shell__header p {
  margin: 0;
  font-size: 0.9375rem;
  color: var(--stage-muted);
}
`;

export const REMOTE_JS = `(() => {
  'use strict';
  const statusEl = document.getElementById('stage-status');
  if (statusEl && !statusEl.dataset.initialized) {
    statusEl.dataset.initialized = '1';
    statusEl.textContent = 'Phone remote shell ready.';
  }
})();
`;
