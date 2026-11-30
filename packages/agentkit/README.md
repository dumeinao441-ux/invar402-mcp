# invar402-agentkit

[![npm](https://img.shields.io/npm/v/invar402-agentkit.svg)](https://www.npmjs.com/package/invar402-agentkit)


Coinbase AgentKit action provider for [Invar402](https://invar402.com). Adds free discovery actions and an unpaid `/verify` lookup to an AgentKit agent.

This package never holds a wallet, API key, or facilitator secret, and it never pays automatically. The AgentKit wallet provider is **not** used to settle Invar402 payments, even when one is attached. Paid `/verify` is settled only if you pass **both** `payWithX402: true` and a host-provided `x402Fetch` wrapper.

Website: https://invar402.com
Network: Base (`eip155:8453`)
Paid lookup: $0.002 USDC

## Install

```bash
npm install invar402-agentkit @coinbase/agentkit zod
```

Until the package is on npm:

```bash
git clone https://github.com/dumeinao441-ux/invar402-mcp.git
cd invar402-mcp/packages/agentkit
npm install
npm run build
```

Enable `experimentalDecorators` and `emitDecoratorMetadata` in your TypeScript project, as required by AgentKit action providers.

## Usage

```ts
import { AgentKit } from "@coinbase/agentkit";
import { invar402ActionProvider } from "invar402-agentkit";

const agentKit = await AgentKit.from({
  actionProviders: [invar402ActionProvider()],
});
```

Ask the agent: "Recommend an x402 service for bitcoin mempool fees, then run a coarse check." It should call `invar402_recommend` then `invar402_check`. It should not expect this provider to settle a payment.

### Opt-in payment

```ts
import { invar402ActionProvider } from "invar402-agentkit";
// Build `paidFetch` yourself with @x402/fetch and your own signer.
// Do not put a private key in this package.

invar402ActionProvider({
  payWithX402: true,
  x402Fetch: paidFetch,
});
```

## Actions

Free: `invar402_search`, `invar402_recommend`, `invar402_preview`, `invar402_leaderboard`, `invar402_check`, `invar402_trial`, `invar402_start_trial`.

Unpaid by default: `invar402_verify`. Returns the 402 quote unless you opted in as above, or you configured trial headers on the client.

`invar402_trial` returns the EIP-191 message to sign. This provider will not sign it with the AgentKit wallet.

## License

MIT.
