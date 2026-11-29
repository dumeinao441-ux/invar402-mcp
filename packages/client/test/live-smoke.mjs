// Live free-route smoke test. Labeled seed/test. Never calls paid routes with a payer.
import assert from "node:assert/strict";
import { Invar402Client } from "../src/index.js";

const client = new Invar402Client({ userAgent: "invar402-client/0.1.0 (seed/test live-smoke)" });

const health = await client.health();
assert.equal(health.status, 200, "live /health should be 200, got " + health.status);
assert.equal(health.body.service, "Invar402");
assert.equal(health.body.ok, true);

const rec = await client.recommend({ need: "btc-fees", limit: 1 });
assert.equal(rec.status, 200, "live /recommend should be 200, got " + rec.status);
assert.ok(Array.isArray(rec.body.services), "recommend should return services");
assert.ok(rec.body.count >= 1, "expected at least one recommendation");

const unpaid = await client.verify({ id: rec.body.services[0].id });
assert.equal(unpaid.paymentRequired, true);
assert.equal(unpaid.paid, false);
assert.ok(unpaid.body.quote, "unpaid live /verify should return a 402 quote, not a paid body");
assert.doesNotMatch(JSON.stringify(unpaid), /PRIVATE_KEY|WALLET_PRIVATE_KEY/);

console.log("ok    live free-route smoke: /health, /recommend, unpaid /verify 402 quote");
