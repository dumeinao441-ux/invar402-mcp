// Invar402 Vercel AI SDK tool factory.
// Never holds payment keys. Pays only when payWithX402 and x402Fetch are both set.
import { tool } from "ai";
import { z } from "zod";
import { Invar402Client, type Invar402ClientOptions, type Invar402RequestResult } from "invar402-client";

export type { Invar402ClientOptions };
export { Invar402Client };

function asJson(result: Invar402RequestResult) {
  return result;
}

export function createInvar402Client(options: Invar402ClientOptions = {}): Invar402Client {
  return new Invar402Client({
    ...options,
    userAgent: options.userAgent || "invar402-ai-sdk/0.1.0",
  });
}

/** Returns a tools record you can pass to generateText / streamText. */
export function createInvar402Tools(options: Invar402ClientOptions = {}) {
  const client = createInvar402Client(options);

  const invar402_search = tool({
    description:
      "Free keyword search over the Invar402 rated catalog of x402 data APIs. Returns grade and last-checked only, not a full trust record.",
    inputSchema: z.object({
      q: z.string().describe("Keyword query over the rated catalog"),
      limit: z.number().int().min(1).max(25).optional(),
    }),
    execute: async ({ q, limit }) => asJson(await client.search({ q, limit })),
  });

  const invar402_recommend = tool({
    description:
      "Free need-based Invar402 recommendations. Example need: btc-fees or bitcoin mempool fees.",
    inputSchema: z.object({
      need: z.string().describe("Need to satisfy, for example btc-fees"),
      limit: z.number().int().min(1).max(10).optional(),
    }),
    execute: async ({ need, limit }) => asJson(await client.recommend({ need, limit })),
  });

  const invar402_preview = tool({
    description: "Free sample of three Invar402 /verify reports in the paid shape.",
    inputSchema: z.object({}),
    execute: async () => asJson(await client.preview()),
  });

  const invar402_leaderboard = tool({
    description: "Free host-level mean Invar402 scores. Informational, not a 24-hour SLA.",
    inputSchema: z.object({
      limit: z.number().int().min(1).max(100).optional(),
      offset: z.number().int().min(0).optional(),
    }),
    execute: async ({ limit, offset }) => asJson(await client.leaderboard({ limit, offset })),
  });

  const invar402_check = tool({
    description: "Free coarse pre-check for one x402 service by id or url. No trust score.",
    inputSchema: z.object({
      id: z.number().int().optional(),
      url: z.string().optional(),
    }),
    execute: async ({ id, url }) => asJson(await client.check({ id, url })),
  });

  const invar402_trial = tool({
    description:
      "Get the free Invar402 weekly trial challenge (3 /verify calls per wallet). Returns the exact EIP-191 message to sign. This tool does not sign and does not pay.",
    inputSchema: z.object({
      address: z.string().optional().describe("0x wallet address"),
    }),
    execute: async ({ address }) => asJson(await client.trial({ address })),
  });

  const invar402_verify = tool({
    description:
      "Look up an Invar402 paid-delivery trust record by id or url. By default this does not pay: it returns the $0.002 USDC x402 quote on Base. It settles a payment only if the tools were created with payWithX402: true and a host-provided x402Fetch.",
    inputSchema: z.object({
      id: z.number().int().optional(),
      url: z.string().optional(),
      pay: z.boolean().optional(),
    }),
    execute: async ({ id, url, pay }) => asJson(await client.verify({ id, url, pay })),
  });

  return {
    client,
    tools: {
      invar402_search,
      invar402_recommend,
      invar402_preview,
      invar402_leaderboard,
      invar402_check,
      invar402_trial,
      invar402_verify,
    },
  };
}
