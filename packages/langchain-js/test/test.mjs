// Offline LangChain JS tool tests against a local mock HTTP server. Labeled seed/test.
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

try {
  const { tools, invar402_search, invar402_recommend, invar402_verify, invar402_check } = createInvar402Tools({
    baseUrl,
    userAgent: "langchain-invar402/0.1.0 (seed/test)",
  });
  assert.equal(tools.length, 7);
  assert.equal(invar402_search.name, "invar402_search");

  const rec = JSON.parse(await invar402_recommend.invoke({ need: "btc-fees" }));
  assert.equal(rec.body.services[0].id, 19);

  const search = JSON.parse(await invar402_search.invoke({ q: "btc" }));
  assert.equal(search.body.services[0].id, 19);

  const check = JSON.parse(await invar402_check.invoke({ id: 19 }));
  assert.equal(check.body.known, true);

  const verify = JSON.parse(await invar402_verify.invoke({ id: 19 }));
  assert.equal(verify.paymentRequired, true);
  assert.equal(verify.paid, false);
  assert.match(verify.body.note, /never pays automatically/);
  assert.doesNotMatch(JSON.stringify(verify), /PRIVATE_KEY|WALLET_PRIVATE_KEY/);
  console.log("ok    langchain-invar402 mock tests (no auto-pay)");
} finally {
  mock.close();
}
