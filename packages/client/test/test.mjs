// Offline tests against a local mock HTTP server. Labeled seed/test.
import assert from "node:assert/strict";
import http from "node:http";
import { Invar402Client } from "../src/index.js";

function startMock() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, "http://127.0.0.1");
      const send = (code, obj) => {
        res.writeHead(code, { "content-type": "application/json" });
        res.end(JSON.stringify(obj));
      };
      if (url.pathname === "/health") return send(200, { ok: true, service: "Invar402", seed: "test" });
      if (url.pathname === "/search") return send(200, { count: 1, q: url.searchParams.get("q"), services: [{ id: 19, name: "demo", grade: "A" }] });
      if (url.pathname === "/recommend") return send(200, { need: url.searchParams.get("need"), count: 1, services: [{ id: 19, recommendation: "proceed" }] });
      if (url.pathname === "/preview") return send(200, { samples: 3, seed: "test" });
      if (url.pathname === "/leaderboard") return send(200, { count: 1, hosts: [{ host: "demo.example" }] });
      if (url.pathname === "/check") return send(200, { known: true, id: Number(url.searchParams.get("id")), last_status: "up" });
      if (url.pathname === "/trial" && req.method === "GET") {
        return send(200, { message: "sign me", address: url.searchParams.get("address"), window: "test" });
      }
      if (url.pathname === "/trial" && req.method === "POST") {
        let raw = "";
        req.on("data", (c) => { raw += c; });
        req.on("end", () => send(200, { ok: true, received: raw.includes("0xsig") }));
        return;
      }
      if (url.pathname === "/verify") {
        if (req.headers["x-invar402-trial-address"] === "0xabc" && req.headers["x-invar402-trial-signature"] === "0xsig") {
          return send(200, { id: 19, grade: "A", verdict: "verified", trial: true });
        }
        if (req.headers["x-paid"] === "1") {
          return send(200, { id: 19, grade: "A", verdict: "verified", paid: true });
        }
        return send(402, { x402Version: 2, error: "payment required", accepts: [{ amount: "2000", network: "eip155:8453" }] });
      }
      if (url.pathname === "/services") return send(402, { x402Version: 2, error: "payment required" });
      send(404, { error: "not_found" });
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

const mock = await startMock();
const baseUrl = "http://127.0.0.1:" + mock.address().port;
let x402Calls = 0;
const x402Fetch = async (url, init) => {
  x402Calls += 1;
  const headers = { ...(init?.headers || {}), "x-paid": "1" };
  return fetch(url, { ...init, headers });
};

try {
  const client = new Invar402Client({ baseUrl, userAgent: "invar402-client/0.1.0 (seed/test)" });

  const health = await client.health();
  assert.equal(health.status, 200);
  assert.equal(health.body.ok, true);

  const search = await client.search({ q: "btc", limit: 5 });
  assert.equal(search.body.services[0].id, 19);

  const rec = await client.recommend({ need: "btc-fees" });
  assert.equal(rec.body.services[0].id, 19);

  const preview = await client.preview();
  assert.equal(preview.body.samples, 3);

  const board = await client.leaderboard({ limit: 10 });
  assert.equal(board.body.hosts[0].host, "demo.example");

  const check = await client.check({ id: 19 });
  assert.equal(check.body.last_status, "up");

  const missing = await client.verify({});
  assert.equal(missing.status, 400);

  const trial = await client.trial({ address: "0xabc" });
  assert.match(trial.body.message, /sign me/);

  const started = await client.startTrial({ address: "0xabc", signature: "0xsig" });
  assert.equal(started.body.ok, true);

  const unpaid = await client.verify({ id: 19 });
  assert.equal(unpaid.status, 402);
  assert.equal(unpaid.paymentRequired, true);
  assert.equal(unpaid.paid, false);
  assert.match(unpaid.body.note, /never pays automatically/);
  assert.equal(unpaid.body.quote.accepts[0].amount, "2000");
  assert.equal(x402Calls, 0);

  const fetchOnly = new Invar402Client({ baseUrl, x402Fetch, userAgent: "invar402-client/0.1.0 (seed/test)" });
  const stillUnpaid = await fetchOnly.verify({ id: 19 });
  assert.equal(stillUnpaid.paymentRequired, true);
  assert.equal(stillUnpaid.paid, false);
  assert.equal(x402Calls, 0);
  assert.match(stillUnpaid.body.note, /payWithX402 is false|never pays automatically/);

  const flagOnly = new Invar402Client({ baseUrl, payWithX402: true, userAgent: "invar402-client/0.1.0 (seed/test)" });
  const blocked = await flagOnly.verify({ id: 19 });
  assert.equal(blocked.paymentRequired, true);
  assert.equal(blocked.paid, false);
  assert.equal(x402Calls, 0);
  assert.match(blocked.body.note, /no x402Fetch was provided/);

  const opted = new Invar402Client({ baseUrl, payWithX402: true, x402Fetch, userAgent: "invar402-client/0.1.0 (seed/test)" });
  const paid = await opted.verify({ id: 19 });
  assert.equal(x402Calls, 1);
  assert.equal(paid.status, 200);
  assert.equal(paid.paid, true);
  assert.equal(paid.body.grade, "A");

  const forcedOff = await opted.verify({ id: 19, pay: false });
  assert.equal(x402Calls, 1);
  assert.equal(forcedOff.paymentRequired, true);

  const withTrial = new Invar402Client({
    baseUrl,
    trialAddress: "0xabc",
    trialSignature: "0xsig",
    userAgent: "invar402-client/0.1.0 (seed/test)",
  });
  const trialVerify = await withTrial.verify({ id: 19 });
  assert.equal(trialVerify.status, 200);
  assert.equal(trialVerify.body.trial, true);
  assert.equal(trialVerify.paid, false);

  const dumped = JSON.stringify({ unpaid, paid, trialVerify });
  assert.doesNotMatch(dumped, /CDP_API|PRIVATE_KEY|WALLET_PRIVATE_KEY|BEGIN OPENSSH/);

  console.log("ok    invar402-client mock tests (no auto-pay unless opted in)");
} finally {
  mock.close();
}
