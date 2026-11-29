// Offline AgentKit provider tests against a local mock HTTP server. Labeled seed/test.
import assert from "node:assert/strict";
import http from "node:http";
import { invar402ActionProvider } from "../dist/index.js";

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
  const provider = invar402ActionProvider({ baseUrl, userAgent: "invar402-agentkit/0.1.0 (seed/test)" });
  assert.equal(provider.name, "invar402");
  assert.equal(provider.supportsNetwork({}), true);

  const rec = JSON.parse(await provider.recommend({ need: "btc-fees" }));
  assert.equal(rec.body.services[0].id, 19);

  const search = JSON.parse(await provider.search({ q: "btc" }));
  assert.equal(search.body.services[0].id, 19);

  const check = JSON.parse(await provider.check({ id: 19 }));
  assert.equal(check.body.known, true);

  const preview = JSON.parse(await provider.preview({}));
  assert.equal(preview.body.samples, 3);

  const verify = JSON.parse(await provider.verify({ id: 19 }));
  assert.equal(verify.paymentRequired, true);
  assert.equal(verify.paid, false);
  assert.match(verify.body.note, /never pays automatically/);
  assert.equal(x402Calls, 0);

  const flagged = invar402ActionProvider({
    baseUrl,
    payWithX402: true,
    x402Fetch,
    userAgent: "invar402-agentkit/0.1.0 (seed/test)",
  });
  // Even with opt-in, a 402 from the mock means the wrapper was invoked; default provider must not invoke it.
  assert.equal(x402Calls, 0);
  await flagged.verify({ id: 19 });
  assert.ok(x402Calls >= 1, "opted-in provider should use x402Fetch");

  const dumped = JSON.stringify(verify);
  assert.doesNotMatch(dumped, /CDP_API|PRIVATE_KEY|WALLET_PRIVATE_KEY/);
  console.log("ok    invar402-agentkit mock tests (no auto-pay unless opted in)");
} finally {
  mock.close();
}
