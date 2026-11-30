# invar402-client

[![npm](https://img.shields.io/npm/v/invar402-client.svg)](https://www.npmjs.com/package/invar402-client)


HTTP client for [Invar402](https://invar402.com). Shared by the AgentKit, LangChain, and Vercel AI SDK plugins in this repository.

The client never holds a wallet, API key, or facilitator secret, and it never pays automatically. Paid `/verify` and `/services` calls return the x402 402 quote unless you opt in with **both** `payWithX402: true` and a host-provided `x402Fetch` wrapper (for example `wrapFetchWithPayment` from `@x402/fetch`). This package will not build a payer from a private key.

Website: https://invar402.com
Network: Base (`eip155:8453`)
Paid lookup: $0.002 USDC

## Install

```bash
npm install invar402-client
```

Until the package is on npm, clone this repository and install the folder:

```bash
git clone https://github.com/dumeinao441-ux/invar402-mcp.git
cd invar402-mcp
npm install ./packages/client
```

## Usage

```js
import { Invar402Client } from "invar402-client";

const client = new Invar402Client(); // never pays

const rec = await client.recommend({ need: "btc-fees", limit: 3 });
const quote = await client.verify({ id: rec.body.services[0].id });
// quote.paymentRequired === true, quote.body.quote is the x402 payment requirements

// Optional: 3 free /verify calls per wallet per week
const challenge = await client.trial({ address: "0xYourAddress" });
// Sign challenge.body.message with personal_sign (EIP-191), then:
// await client.startTrial({ address, signature });
// const paidShape = new Invar402Client({ trialAddress: address, trialSignature: signature });
```

Opt-in payment, only when you already have an x402 fetch wrapper:

```js
import { wrapFetchWithPayment, x402Client } from "@x402/fetch";
// Build `paidFetch` with your own signer. Do not put a private key in this package.

const client = new Invar402Client({
  payWithX402: true,
  x402Fetch: paidFetch,
});
const report = await client.verify({ id: 19 });
```

## Methods

Free (rate-limited by the API): `health`, `check`, `search`, `recommend`, `preview`, `leaderboard`, `trial`, `startTrial`.

Unpaid by default: `verify`, `services`. These settle a payment only when `payWithX402` and `x402Fetch` are both set.

## License

MIT.
