# langchain-invar402

[![npm](https://img.shields.io/npm/v/langchain-invar402.svg)](https://www.npmjs.com/package/langchain-invar402)


LangChain JS tools for [Invar402](https://invar402.com).

This package never holds a wallet, API key, or facilitator secret, and it never pays automatically. Paid `/verify` returns the x402 quote unless you pass **both** `payWithX402: true` and a host-provided `x402Fetch` wrapper.

Website: https://invar402.com
Network: Base (`eip155:8453`)
Paid lookup: $0.002 USDC

## Install

```bash
npm install langchain-invar402 @langchain/core zod
```

Until the package is on npm, clone this repository and install `packages/langchain-js` after `npm install` / `npm run build` in that folder (it depends on the sibling `invar402-client` package).

## Usage

```ts
import { createAgent } from "langchain";
import { createInvar402Tools } from "langchain-invar402";

const { tools } = createInvar402Tools();
const agent = createAgent({ model, tools });
```

Ask the agent: "Recommend an x402 service for bitcoin mempool fees, then preview the report shape."

### Opt-in payment

```ts
createInvar402Tools({
  payWithX402: true,
  x402Fetch: paidFetch, // host-provided wrapFetchWithPayment; never a raw private key
});
```

## Tools

Free: `invar402_search`, `invar402_recommend`, `invar402_preview`, `invar402_leaderboard`, `invar402_check`, `invar402_trial`.

Unpaid by default: `invar402_verify`.

## License

MIT.
