# Invar402 public packages

[![npm](https://img.shields.io/npm/v/invar402-mcp.svg)](https://www.npmjs.com/package/invar402-mcp)
[![PyPI](https://img.shields.io/pypi/v/langchain-invar402.svg)](https://pypi.org/project/langchain-invar402/)

This repository holds the [Invar402](https://invar402.com) MCP server and thin plugins for other agent frameworks. Every package is our own MIT-licensed code. None of them hold a wallet, API key, or facilitator secret, and none of them pay automatically.

Website: https://invar402.com
Network: Base (`eip155:8453`)
Paid lookup: $0.002 USDC

Paid `/verify` and `/services` calls return the x402 402 quote unless the developer opts in with **both** a `payWithX402` / `pay_with_x402` flag and a host-provided x402 fetch wrapper. Packages will not build a payer from a private key or from an AgentKit wallet.

## Packages

| Folder | Registry name | What it is |
| --- | --- | --- |
| (repo root) | `invar402-mcp` (npm) | Stdio MCP server |
| `packages/client` | `invar402-client` (npm) | Shared HTTP client |
| `packages/agentkit` | `invar402-agentkit` (npm) | Coinbase AgentKit action provider (TypeScript) |
| `packages/agentkit-py` | `invar402-agentkit` (PyPI) | Coinbase AgentKit action provider (Python) |
| `packages/langchain-py` | `langchain-invar402` (PyPI) | LangChain tools (Python) |
| `packages/langchain-js` | `langchain-invar402` (npm) | LangChain tools (JavaScript) |
| `packages/ai-sdk` | `invar402-ai-sdk` (npm) | Vercel AI SDK tool factory |

Names were still unpublished (available) on npm and PyPI as of 29 Nov 2026, 11:51 PM PT (America/Los_Angeles). See [PUBLISH.md](./PUBLISH.md) for the exact publish commands.

## Install

```bash
npm install -g invar402-mcp
# or run without a global install:
npx -y invar402-mcp
```

Python plugins (after PyPI publish):

```bash
pip install langchain-invar402
pip install invar402-agentkit
```

Other npm packages: `npm install invar402-client`, `npm install invar402-agentkit`, `npm install langchain-invar402`, `npm install invar402-ai-sdk`.

To run tests from source:

```bash
git clone https://github.com/dumeinao441-ux/invar402-mcp.git
cd invar402-mcp
npm test                 # MCP server only
bash scripts/test-all.sh # every package, plus a live free-route smoke test
```

Set `INVAR402_LIVE=0` to skip the live smoke test.

## invar402-mcp

A stdio [MCP](https://modelcontextprotocol.io) server. It adds Invar402's free discovery tools and unpaid paid-route quotes to an agent's tool list. When `/verify` or `/services` requires payment, the tool returns the x402 quote in-band. The host agent's own wallet decides whether to pay.

Requires Node.js 18 or later. Zero dependencies.

```bash
npx -y invar402-mcp
```

Optional environment:

- `INVAR402_BASE` — API base, default `https://invar402.com`
- `INVAR402_LABEL` — included in the User-Agent

### Claude Desktop, Cursor, or mcp.so

```json
{
  "mcpServers": {
    "invar402": {
      "command": "npx",
      "args": ["-y", "invar402-mcp"]
    }
  }
}
```

To pin a local checkout instead, use `"command": "node"` and `"args": ["/absolute/path/to/invar402-mcp/src/index.mjs"]`.

### Tools

Free routes (rate-limited by the API):

- `health` — Worker health and catalog stats
- `check` — Coarse pre-check for one service by `id` or `url` (no trust score)
- `search` — Keyword search over the rated catalog
- `recommend` — Need-based picks, such as `btc-fees` or `bitcoin mempool fees`
- `preview` — Three sample `/verify` reports in the paid shape
- `leaderboard` — Host-level mean scores
- `rankings` — Category rankings (omit `category` to list categories; pass e.g. `crypto-price` or `weather` for a ranked list)
- `compare` — Price-vs-quality compare (`id`, `q`, or `category`) with a `value_pick`
- `watch_create` — Create a free grade-drop watchlist (`ids`, optional `threshold`); returns a 30-day token
- `watch_changes` — Poll grade changes since the last poll (`token`)
- `get_history` — Daily score and uptime history for one service (`id`, optional `days`); days with no stored observation are null
- `seller_selfcheck` — Unpaid self-check of one https x402 endpoint (`url`); never pays

Unpaid paid routes (this server does not pay):

- `verify` — GET `/verify`. If payment is required, returns the 402 quote
- `services` — GET `/services`. If payment is required, returns the 402 quote
- `verify_bulk` — GET `/verify/bulk?ids=...`. If payment is required, returns the 402 quote. Flat $0.01 USDC for up to 20 ids. This server never pays.

To get a full paid record, use an x402 client or start a 3-call weekly trial at `https://invar402.com/trial`. See also `https://invar402.com/llms.txt`.

### Example

Ask the agent: "Recommend an x402 service for bitcoin mempool fees, then preview the report shape."

The agent should call `recommend` with `need=btc-fees`, then `preview` or `check`. It should not expect this MCP server to settle a payment.

## License

MIT. This package is our own code. Public MIT and Apache clients were used only as shape guides. No payment keys are included.
