// Invar402 LangChain JS tools.
// Never holds payment keys. Pays only when payWithX402 and x402Fetch are both set.
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { Invar402Client, type Invar402ClientOptions, type Invar402RequestResult } from "invar402-client";

export type { Invar402ClientOptions };
export { Invar402Client };

function asText(result: Invar402RequestResult): string {
  return JSON.stringify(result, null, 2);
}

export function createInvar402Client(options: Invar402ClientOptions = {}): Invar402Client {
  return new Invar402Client({
    ...options,
    userAgent: options.userAgent || "langchain-invar402/0.1.0",
  });
}

/** Returns LangChain StructuredTools for Invar402 free routes and unpaid /verify. */
export function createInvar402Tools(options: Invar402ClientOptions = {}) {
  const client = createInvar402Client(options);

  const invar402_search = tool(
    async ({ q, limit }: { q: string; limit?: number }) => asText(await client.search({ q, limit })),
    {
      name: "invar402_search",
      description:
        "Free keyword search over the Invar402 rated catalog of x402 data APIs. Returns grade and last-checked only, not a full trust record.",
      schema: z.object({
        q: z.string().describe("Keyword query over the rated catalog"),
        limit: z.number().int().min(1).max(25).optional(),
      }),
    },
  );

  const invar402_recommend = tool(
    async ({ need, limit }: { need: string; limit?: number }) =>
      asText(await client.recommend({ need, limit })),
    {
      name: "invar402_recommend",
      description:
        "Free need-based Invar402 recommendations. Example need: btc-fees or bitcoin mempool fees.",
      schema: z.object({
        need: z.string().describe("Need to satisfy, for example btc-fees"),
        limit: z.number().int().min(1).max(10).optional(),
      }),
    },
  );

  const invar402_preview = tool(async () => asText(await client.preview()), {
    name: "invar402_preview",
    description: "Free sample of three Invar402 /verify reports in the paid shape.",
    schema: z.object({}),
  });

  const invar402_leaderboard = tool(
    async ({ limit, offset }: { limit?: number; offset?: number }) =>
      asText(await client.leaderboard({ limit, offset })),
    {
      name: "invar402_leaderboard",
      description: "Free host-level mean Invar402 scores. Informational, not a 24-hour SLA.",
      schema: z.object({
        limit: z.number().int().min(1).max(100).optional(),
        offset: z.number().int().min(0).optional(),
      }),
    },
  );

  const invar402_check = tool(
    async ({ id, url }: { id?: number; url?: string }) => asText(await client.check({ id, url })),
    {
      name: "invar402_check",
      description: "Free coarse pre-check for one x402 service by id or url. No trust score.",
      schema: z.object({
        id: z.number().int().optional(),
        url: z.string().optional(),
      }),
    },
  );

  const invar402_trial = tool(
    async ({ address }: { address?: string }) => asText(await client.trial({ address })),
    {
      name: "invar402_trial",
      description:
        "Get the free Invar402 weekly trial challenge (3 /verify calls per wallet). Returns the exact EIP-191 message to sign. This tool does not sign and does not pay.",
      schema: z.object({
        address: z.string().optional().describe("0x wallet address"),
      }),
    },
  );

  const invar402_verify = tool(
    async ({ id, url, pay }: { id?: number; url?: string; pay?: boolean }) =>
      asText(await client.verify({ id, url, pay })),
    {
      name: "invar402_verify",
      description:
        "Look up an Invar402 paid-delivery trust record by id or url. By default this does not pay: it returns the $0.002 USDC x402 quote on Base. It settles a payment only if the tools were created with payWithX402: true and a host-provided x402Fetch.",
      schema: z.object({
        id: z.number().int().optional(),
        url: z.string().optional(),
        pay: z.boolean().optional(),
      }),
    },
  );

  return {
    client,
    tools: [
      invar402_search,
      invar402_recommend,
      invar402_preview,
      invar402_leaderboard,
      invar402_check,
      invar402_trial,
      invar402_verify,
    ],
    invar402_search,
    invar402_recommend,
    invar402_preview,
    invar402_leaderboard,
    invar402_check,
    invar402_trial,
    invar402_verify,
  };
}
