// northlight — a small personal status page.
// One readable file. No proxy, no tunnel, no hidden code.
const http = require("node:http");

const PORT = Number(process.env.SERVER_PORT || process.env.PORT || 5219);
const HOST = "0.0.0.0";
const STARTED = Date.now();
let lastCheck = null;

async function check(url, timeoutMs = 9000) {
  const t0 = Date.now();
  try {
    const res = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { "user-agent": "northlight-status/1.0" },
    });
    const text = await res.text();
    return { url, status: res.status, ms: Date.now() - t0, body: text.slice(0, 160) };
  } catch (err) {
    return { url, status: 0, ms: Date.now() - t0, error: String(err && err.message ? err.message : err) };
  }
}

async function runChecks() {
  const [reach, ip] = await Promise.all([
    check("https://connectivitycheck.gstatic.com/generate_204"),
    check("https://api.ipify.org?format=json"),
  ]);
  let egress = null;
  try { egress = JSON.parse(ip.body).ip; } catch (_) { /* ignore */ }
  lastCheck = { at: new Date().toISOString(), generate_204: reach, egress_ip: egress, ip_check: ip };
  return lastCheck;
}

const page = () => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>northlight · status</title>
<style>body{font-family:system-ui,sans-serif;background:#0d1117;color:#e6edf3;margin:0;display:grid;place-items:center;min-height:100vh}
main{max-width:560px;padding:28px;border:1px solid #30363d;border-radius:14px;background:#161b22}
h1{font-size:20px;margin:0 0 6px}p{color:#8b949e;margin:6px 0 16px}pre{background:#0d1117;padding:12px;border-radius:8px;overflow:auto;font-size:12px}
a{color:#58a6ff}</style></head><body><main>
<h1>northlight</h1><p>Personal status page · uptime ${Math.round((Date.now() - STARTED) / 1000)}s</p>
<pre id="out">${lastCheck ? JSON.stringify(lastCheck, null, 2) : "No check run yet. Open /probe once."}</pre>
<p><a href="/probe">run a connectivity check</a> · <a href="/health">health</a></p>
</main></body></html>`;

const server = http.createServer(async (req, res) => {
  const path = new URL(req.url, `http://${req.headers.host || "localhost"}`).pathname;
  if (path === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ ok: true, service: "northlight", uptime_s: Math.round((Date.now() - STARTED) / 1000), time: new Date().toISOString() }));
  }
  if (path === "/probe") {
    const result = await runChecks();
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify(result, null, 2));
  }
  if (path === "/") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    return res.end(page());
  }
  res.writeHead(404, { "content-type": "text/plain" });
  res.end("not found");
});

server.listen(PORT, HOST, () => console.log(`northlight listening on ${HOST}:${PORT}`));
