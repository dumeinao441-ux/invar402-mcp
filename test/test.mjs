// Offline MCP tests against a local mock HTTP server. Labeled seed/test.
import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const bin = join(here, "../src/index.mjs");

function startMock() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, "http://127.0.0.1");
      const send = (code, obj) => {
        res.writeHead(code, { "content-type": "application/json" });
        res.end(JSON.stringify(obj));
      };
      if (url.pathname === "/health") return send(200, { ok: true, service: "Invar402", seed: "test" });
      if (url.pathname === "/search") return send(200, { count: 1, q: url.searchParams.get("q"), services: [{ id: 19, name: "demo", grade: "A", verify: "/verify?id=19" }] });
      if (url.pathname === "/recommend/pick") {
        const need = url.searchParams.get("need") || "";
        if (need === "nomatch") return send(200, { need, count: 0, services: [], charged: false });
        return send(402, { x402Version: 2, error: "payment required", accepts: [{ amount: "5000" }] });
      }
      if (url.pathname === "/recommend") return send(200, { need: url.searchParams.get("need"), count: 1, services: [{ id: 19, recommendation: "proceed" }] });
      if (url.pathname === "/rankings") return send(200, { sort: "delivery_then_grade", category: url.searchParams.get("category") || null, categories: [{ category: "crypto-price", count: 1, top: { id: 58, grade: "A" } }], items: url.searchParams.get("category") ? [{ rank: 1, id: 58, grade: "A", delivery_status: "verified" }] : undefined });
      if (url.pathname === "/compare") return send(200, { category: "crypto-price", items: [{ id: 58, role: "peer", price_usdc: 0.001, grade: "A", delivery_status: "verified", value_pick: true }], value_pick: { id: 58, reason: "Lowest price among paid-delivery verified services in this set ($0.001 USDC)." } });
      if (url.pathname === "/verify") return send(402, { x402Version: 2, error: "payment required", accepts: [{ amount: "2000" }] });
      if (url.pathname === "/verify/bulk") return send(402, { x402Version: 2, error: "payment required", accepts: [{ amount: "10000" }], resource: { serviceName: "Invar402 bulk trust scores" } });
      if (url.pathname === "/watch" && req.method === "POST") {
        let raw = "";
        req.on("data", (c) => { raw += c; });
        req.on("end", () => {
          let ids = [];
          try { ids = JSON.parse(raw || "{}").ids || []; } catch { ids = []; }
          return send(201, { token: "ab" + "cd"*31, poll: "/watch/abcd/changes", ids, threshold: null, expires_in_days: 30, note: "seed/test" });
        });
        return;
      }
      if (url.pathname.endsWith("/changes") && url.pathname.startsWith("/watch/")) return send(200, { count: 0, dropped_count: 0, changes: [], note: "seed/test" });
      if (url.pathname === "/history") return send(200, { id: Number(url.searchParams.get("id")), days: Number(url.searchParams.get("days") || 30), data_since: "2026-11-24", points: [{ date: "2026-11-24", grade: "A", trust_score: 92.5, probes_up: 4, probes_down: 0, uptime_pct: 100, paid_delivery: null }], note: "seed/test" });
      if (url.pathname === "/selfcheck") return send(200, { url: url.searchParams.get("url"), reachable: true, http_402: true, x402_version: 2, paid: false, pitfalls: [], note: "seed/test" });
      send(404, { error: "not_found" });
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

function rpcContentLength(child, msg) {
  return new Promise((resolve, reject) => {
    let buf = Buffer.alloc(0);
    const onData = (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      const idx = buf.indexOf("\r\n\r\n");
      if (idx === -1) return;
      const header = buf.slice(0, idx).toString("utf8");
      const m = header.match(/Content-Length:\s*(\d+)/i);
      if (!m) return;
      const len = Number(m[1]);
      const start = idx + 4;
      if (buf.length < start + len) return;
      child.stdout.off("data", onData);
      try { resolve(JSON.parse(buf.slice(start, start + len).toString("utf8"))); }
      catch (e) { reject(e); }
    };
    child.stdout.on("data", onData);
    const body = Buffer.from(JSON.stringify(msg), "utf8");
    child.stdin.write("Content-Length: " + body.length + "\r\n\r\n");
    child.stdin.write(body);
    setTimeout(() => reject(new Error("timeout waiting for " + msg.method)), 8000);
  });
}

function rpcNdjson(child, msg) {
  return new Promise((resolve, reject) => {
    let buf = Buffer.alloc(0);
    const onData = (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      const text = buf.toString("utf8");
      if (/Content-Length:/i.test(text)) {
        child.stdout.off("data", onData);
        reject(new Error("NDJSON client received Content-Length output: " + text.slice(0, 200)));
        return;
      }
      const nl = buf.indexOf("\n");
      if (nl === -1) return;
      const line = buf.slice(0, nl).toString("utf8").trim();
      child.stdout.off("data", onData);
      try { resolve(JSON.parse(line)); }
      catch (e) { reject(e); }
    };
    child.stdout.on("data", onData);
    child.stdin.write(JSON.stringify(msg) + "\n");
    setTimeout(() => reject(new Error("timeout waiting for " + msg.method)), 8000);
  });
}

function spawnServer(base) {
  return spawn(process.execPath, [bin], {
    env: { ...process.env, INVAR402_BASE: base, INVAR402_LABEL: "seed/test" },
    stdio: ["pipe", "pipe", "inherit"],
  });
}

const mock = await startMock();
const base = "http://127.0.0.1:" + mock.address().port;
const child = spawnServer(base);

try {
  const init = await rpcContentLength(child, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "test", version: "0" } } });
  assert.equal(init.result.serverInfo.name, "invar402-mcp");
  const listed = await rpcContentLength(child, { jsonrpc: "2.0", id: 2, method: "tools/list" });
  const names = listed.result.tools.map((t) => t.name);
  for (const n of ["health", "search", "recommend", "verify", "pick", "services", "check", "preview", "leaderboard", "rankings", "compare", "verify_bulk", "watch_create", "watch_changes", "get_history", "seller_selfcheck"]) {
    assert.ok(names.includes(n), "missing tool " + n);
  }
  const health = await rpcContentLength(child, { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "health", arguments: {} } });
  assert.match(health.result.content[0].text, /"ok": true/);
  const search = await rpcContentLength(child, { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "search", arguments: { q: "btc" } } });
  assert.match(search.result.content[0].text, /"id": 19/);
  const ranks = await rpcContentLength(child, { jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "rankings", arguments: { category: "crypto-price" } } });
  assert.match(ranks.result.content[0].text, /"id": 58/);
  assert.match(ranks.result.content[0].text, /delivery_then_grade/);
  const cmp = await rpcContentLength(child, { jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "compare", arguments: { category: "crypto-price" } } });
  assert.match(cmp.result.content[0].text, /value_pick/);
  assert.match(cmp.result.content[0].text, /"id": 58/);
  const verify = await rpcContentLength(child, { jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "verify", arguments: { id: 19 } } });
  const vtext = verify.result.content[0].text;
  assert.match(vtext, /paymentRequired": true/);
  assert.match(vtext, /never pays/);
  assert.doesNotMatch(vtext, /CDP_API|PRIVATE_KEY|WALLET_PRIVATE_KEY/);
  const pick402 = await rpcContentLength(child, { jsonrpc: "2.0", id: 13, method: "tools/call", params: { name: "pick", arguments: { need: "bitcoin mempool fees" } } });
  const ptext = pick402.result.content[0].text;
  assert.match(ptext, /paymentRequired": true/);
  assert.match(ptext, /never pays/);
  assert.match(ptext, /5000/);
  assert.doesNotMatch(ptext, /CDP_API|PRIVATE_KEY|WALLET_PRIVATE_KEY/);
  const pickEmpty = await rpcContentLength(child, { jsonrpc: "2.0", id: 14, method: "tools/call", params: { name: "pick", arguments: { need: "nomatch" } } });
  const ebody = JSON.parse(pickEmpty.result.content[0].text);
  assert.equal(ebody.status, 200);
  assert.ok(ebody.paymentRequired !== true);
  assert.equal(ebody.body.count, 0);
  assert.equal(ebody.body.charged, false);
  const pick400 = await rpcContentLength(child, { jsonrpc: "2.0", id: 15, method: "tools/call", params: { name: "pick", arguments: {} } });
  const b400 = JSON.parse(pick400.result.content[0].text);
  assert.equal(b400.status, 400);
  const bulk = await rpcContentLength(child, { jsonrpc: "2.0", id: 8, method: "tools/call", params: { name: "verify_bulk", arguments: { ids: "19,14" } } });
  const btext = bulk.result.content[0].text;
  assert.match(btext, /paymentRequired": true/);
  assert.match(btext, /never pays/);
  assert.match(btext, /10000/);
  assert.doesNotMatch(btext, /CDP_API|PRIVATE_KEY|WALLET_PRIVATE_KEY/);
  const wcreate = await rpcContentLength(child, { jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: "watch_create", arguments: { ids: "19,14" } } });
  const wct = wcreate.result.content[0].text;
  assert.match(wct, /"token"/);
  assert.match(wct, /expires_in_days/);
  const wch = await rpcContentLength(child, { jsonrpc: "2.0", id: 10, method: "tools/call", params: { name: "watch_changes", arguments: { token: "ab" + "cd".repeat(31) } } });
  assert.match(wch.result.content[0].text, /"changes"/);
  const hist = await rpcContentLength(child, { jsonrpc: "2.0", id: 11, method: "tools/call", params: { name: "get_history", arguments: { id: 19, days: 30 } } });
  const histBody = JSON.parse(hist.result.content[0].text);
  assert.equal(histBody.status, 200);
  assert.ok(histBody.paymentRequired !== true);
  assert.equal(histBody.body.id, 19);
  assert.equal(histBody.body.data_since, "2026-11-24");
  const sc = await rpcContentLength(child, { jsonrpc: "2.0", id: 12, method: "tools/call", params: { name: "seller_selfcheck", arguments: { url: "https://good.example.com/v1" } } });
  const scBody = JSON.parse(sc.result.content[0].text);
  assert.equal(scBody.status, 200);
  assert.ok(scBody.paymentRequired !== true);
  assert.equal(scBody.body.paid, false);
  assert.equal(scBody.body.http_402, true);
  assert.doesNotMatch(wct + wch.result.content[0].text + hist.result.content[0].text + sc.result.content[0].text, /CDP_API|PRIVATE_KEY|WALLET_PRIVATE_KEY/);
  assert.equal(init.result.serverInfo.version, "0.1.3");
  console.log("ok    MCP Content-Length framing tools + unpaid quotes, watch, get_history, and seller_selfcheck, no auto-pay");
} finally {
  child.kill();
}

const ndjsonChild = spawnServer(base);
try {
  const init = await rpcNdjson(ndjsonChild, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "test-ndjson", version: "0" } } });
  assert.equal(init.result.serverInfo.name, "invar402-mcp");
  assert.equal(init.result.serverInfo.version, "0.1.3");
  const listed = await rpcNdjson(ndjsonChild, { jsonrpc: "2.0", id: 2, method: "tools/list" });
  const names = listed.result.tools.map((t) => t.name);
  assert.ok(names.includes("health") && names.includes("search"));
  const health = await rpcNdjson(ndjsonChild, { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "health", arguments: {} } });
  assert.match(health.result.content[0].text, /"ok": true/);
  const search = await rpcNdjson(ndjsonChild, { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "search", arguments: { q: "btc" } } });
  assert.match(search.result.content[0].text, /"id": 19/);
  console.log("ok    MCP newline-delimited JSON framing (initialize, listTools, health, search)");
} finally {
  ndjsonChild.kill();
  mock.close();
}
