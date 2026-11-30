# invar402-ai-sdk

[![npm](https://img.shields.io/npm/v/invar402-ai-sdk.svg)](https://www.npmjs.com/package/invar402-ai-sdk)


Vercel AI SDK tool factory for [Invar402](https://invar402.com).

This package never holds a wallet, API key, or facilitator secret, and it never pays automatically. Paid `/verify` returns the x402 quote unless you pass **both** `payWithX402: true` and a host-provided `x402Fetch` wrapper.

Website: https://invar402.com
Network: Base (`eip155:8453`)
Paid lookup: $0.002 USDC

Requires the Vercel AI SDK `ai` package v5 or later (`inputSchema` tool style). AI SDK 7 is supported.

## Install

```bash
npm install invar402-ai-sdk ai zod
```

Until the package is on npm, clone this repository and install `packages/ai-sdk` after `npm install` / `npm run build` in that folder.

## Usage

```ts
import { generateText } from "ai";
import { createInvar402Tools } from "invar402-ai-sdk";

const { tools } = createInvar402Tools();

const { text } = await generateText({
  model,
  prompt: "Recommend an x402 service for bitcoin mempool fees, then preview the report shape.",
  tools,
});
```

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

The same MCP server in this repository also works with the AI SDK's MCP client helpers if you prefer not to take a native tool factory.

## License

MIT.
