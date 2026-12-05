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

All of these names are published. See [PUBLISH.md](./PUBLISH.md) for later release commands.

## Install

The MCP server is [`invar402-mcp`](https://www.npmjs.com/package/invar402-mcp) on npm, currently `0.1.3`. Listings: [mcp.so](https://mcp.so/server/invar402/invar402-mcp) and [Glama](https://glama.ai/mcp/servers/dumeinao441-ux/invar402-mcp).

A hosted copy needs no install and no key: add `https://invar402.com/mcp` (Streamable HTTP) as a remote MCP server. `verify` gives each caller 10 free checks per UTC day, then returns the x402 $0.002 quote; the other tools are free.

[![dumeinao441-ux/invar402-mcp MCP server](https://glama.ai/mcp/servers/dumeinao441-ux/invar402-mcp/badges/score.svg)](https://glama.ai/mcp/servers/dumeinao441-ux/invar402-mcp)

### npx (recommended)

No global install is required:

```bash
npx -y invar402-mcp
```

Or `npm install -g invar402-mcp`.

Claude Desktop, Cursor, or mcp.so:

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

Optional environment: `INVAR402_BASE` (API base, default `https://invar402.com`) and `INVAR402_LABEL` (included in the User-Agent).

### Docker

The `Dockerfile` at the repo root starts the stdio server with no secrets. stdin must stay attached (`-i`); there is no HTTP port.

```bash
git clone https://github.com/dumeinao441-ux/invar402-mcp.git
cd invar402-mcp
docker build -t invar402-mcp .
docker run --rm -i invar402-mcp
```

```json
{
  "mcpServers": {
    "invar402": {
      "command": "docker",
      "args": ["run", "--rm", "-i", "invar402-mcp"]
    }
  }
}
```

Pass optional env with `-e INVAR402_BASE=...` and `-e INVAR402_LABEL=...`. `podman` works with the same flags. Glama builds this Dockerfile for its listing once their review finishes.

### From a local checkout

```bash
git clone https://github.com/dumeinao441-ux/invar402-mcp.git
cd invar402-mcp
node bin/invar402-mcp.js
```

To pin a checkout in a client, use `"command": "node"` and `"args": ["/absolute/path/to/invar402-mcp/bin/invar402-mcp.js"]`. `src/index.mjs` also works.

### Python and other npm packages

```bash
pip install langchain-invar402
pip install invar402-agentkit
```

Other npm packages: `npm install invar402-client`, `npm install invar402-agentkit`, `npm install langchain-invar402`, `npm install invar402-ai-sdk`. PyPI: [`langchain-invar402`](https://pypi.org/project/langchain-invar402/), [`invar402-agentkit`](https://pypi.org/project/invar402-agentkit/).

### Tests from source

```bash
git clone https://github.com/dumeinao441-ux/invar402-mcp.git
cd invar402-mcp
npm test                 # MCP server only
bash scripts/test-all.sh # every package, plus a live free-route smoke test
```

Set `INVAR402_LIVE=0` to skip the live smoke test.

## invar402-mcp

A stdio [MCP](https://modelcontextprotocol.io) server. It adds Invar402's free discovery tools and unpaid paid-route quotes to an agent's tool list. When `/verify` or `/services` requires payment, the tool returns the x402 quote in-band. The host agent's own wallet decides whether to pay.

Requires Node.js 18 or later. Zero dependencies. Use the npx, Docker, or checkout commands in [Install](#install).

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
- `pick` — GET `/recommend/pick`. Shares the 10 free checks a day with `verify`, then $0.005. If payment is required, returns the 402 quote. A search with no match is not charged
- `services` — GET `/services`. If payment is required, returns the 402 quote
- `verify_bulk` — GET `/verify/bulk?ids=...`. If payment is required, returns the 402 quote. Flat $0.01 USDC for up to 20 ids. This server never pays.

To get a full paid record, use an x402 client or start a 3-call weekly trial at `https://invar402.com/trial`. See also `https://invar402.com/llms.txt`.

### Example

Ask the agent: "Recommend an x402 service for bitcoin mempool fees, then preview the report shape."

The agent should call `recommend` with `need=btc-fees`, then `preview` or `check`. It should not expect this MCP server to settle a payment.

## License

MIT. This package is our own code. Public MIT and Apache clients were used only as shape guides. No payment keys are included.
