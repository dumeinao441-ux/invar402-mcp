// Offline Vercel AI SDK tool tests against a local mock HTTP server. Labeled seed/test.
import assert from "node:assert/strict";
import http from "node:http";
import { createInvar402Tools } from "../dist/index.js";

function startMock() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, "http://127.0.0.1");
      const send = (code, obj) => {
        res.writeHead(code, { "content-type": "application/json" });
        res.end(JSON.stringify(obj));
      };
      if (url.pathname === "/recommend") return send(200, { need: url.searchParams.get("need"), count: 1, services: [{ id: 19 }] });
      if (url.pathname === "/search") return send(200, { count: 1, services: [{ id: 19 }] });
      if (url.pathname === "/check") return send(200, { known: true, id: 19 });
      if (url.pathname === "/preview") return send(200, { samples: 3 });
      if (url.pathname === "/leaderboard") return send(200, { hosts: [] });
      if (url.pathname === "/trial") return send(200, { message: "sign me" });
      if (url.pathname === "/verify") return send(402, { x402Version: 2, error: "payment required", accepts: [{ amount: "2000" }] });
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
  return fetch(url, init);
};

try {
  const { tools } = createInvar402Tools({
    baseUrl,
    userAgent: "invar402-ai-sdk/0.1.0 (seed/test)",
  });
  assert.ok(tools.invar402_search);
  assert.ok(typeof tools.invar402_verify.execute === "function");

  const rec = await tools.invar402_recommend.execute({ need: "btc-fees" }, { toolCallId: "t1", messages: [] });
  assert.equal(rec.body.services[0].id, 19);

  const search = await tools.invar402_search.execute({ q: "btc" }, { toolCallId: "t2", messages: [] });
  assert.equal(search.body.services[0].id, 19);

  const verify = await tools.invar402_verify.execute({ id: 19 }, { toolCallId: "t3", messages: [] });
  assert.equal(verify.paymentRequired, true);
  assert.equal(verify.paid, false);
  assert.match(verify.body.note, /never pays automatically/);
  assert.equal(x402Calls, 0);

  const opted = createInvar402Tools({
    baseUrl,
    payWithX402: true,
    x402Fetch,
    userAgent: "invar402-ai-sdk/0.1.0 (seed/test)",
  });
  await opted.tools.invar402_verify.execute({ id: 19 }, { toolCallId: "t4", messages: [] });
  assert.ok(x402Calls >= 1, "opted-in tools should use x402Fetch");

  assert.doesNotMatch(JSON.stringify(verify), /PRIVATE_KEY|WALLET_PRIVATE_KEY/);
  console.log("ok    invar402-ai-sdk mock tests (no auto-pay unless opted in)");
} finally {
  mock.close();
}
