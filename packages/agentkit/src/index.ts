// Invar402 Coinbase AgentKit action provider.
// Never holds payment keys. Pays only when payWithX402 and x402Fetch are both set.
import { ActionProvider, CreateAction, type Network, type WalletProvider } from "@coinbase/agentkit";
import { z } from "zod";
import { Invar402Client, type Invar402ClientOptions, type Invar402RequestResult } from "invar402-client";

export type { Invar402ClientOptions };
export { Invar402Client };

export type Invar402ActionProviderOptions = Invar402ClientOptions;

function asText(result: Invar402RequestResult): string {
  return JSON.stringify(result, null, 2);
}

const SearchSchema = z
  .object({
    q: z.string().describe("Keyword query over the rated Invar402 catalog"),
    limit: z.number().int().min(1).max(25).optional().describe("Max results, 1-25"),
  })
  .strip();

const RecommendSchema = z
  .object({
    need: z.string().describe("Need to satisfy, for example btc-fees or bitcoin mempool fees"),
    limit: z.number().int().min(1).max(10).optional().describe("Max results, 1-10"),
  })
  .strip();

const CheckSchema = z
  .object({
    id: z.number().int().optional().describe("Invar402 service id"),
    url: z.string().optional().describe("Service URL"),
  })
  .strip();

const LeaderboardSchema = z
  .object({
    limit: z.number().int().min(1).max(100).optional(),
    offset: z.number().int().min(0).optional(),
  })
  .strip();

const EmptySchema = z.object({}).strip();

const TrialSchema = z
  .object({
    address: z.string().optional().describe("0x wallet address to bind the weekly trial to"),
  })
  .strip();

const StartTrialSchema = z
  .object({
    address: z.string().describe("0x wallet address"),
    signature: z.string().describe("EIP-191 personal_sign signature of the trial message"),
  })
  .strip();

const VerifySchema = z
  .object({
    id: z.number().int().optional().describe("Invar402 service id"),
    url: z.string().optional().describe("Service URL"),
    pay: z
      .boolean()
      .optional()
      .describe("Attempt payment only if the provider was constructed with payWithX402 and x402Fetch. Default is that construction-time opt-in. This package never pays otherwise."),
  })
  .strip();

/**
 * Coinbase AgentKit action provider for Invar402.
 *
 * The AgentKit wallet is not used to pay. If you want paid /verify, wrap your
 * own x402 fetch client and pass both payWithX402: true and x402Fetch.
 */
export class Invar402ActionProvider extends ActionProvider<WalletProvider> {
  readonly client: Invar402Client;

  constructor(options: Invar402ActionProviderOptions = {}) {
    super("invar402", []);
    this.client = new Invar402Client({
      ...options,
      userAgent: options.userAgent || "invar402-agentkit/0.1.0",
    });
  }

  supportsNetwork = (_network: Network): boolean => true;

  @CreateAction({
    name: "invar402_search",
    description:
      "Free keyword search over the Invar402 rated catalog of x402 data APIs. Returns grade and last-checked only, not a full trust record.",
    schema: SearchSchema,
  })
  async search(args: z.infer<typeof SearchSchema>): Promise<string> {
    return asText(await this.client.search(args));
  }

  @CreateAction({
    name: "invar402_recommend",
    description:
      "Free need-based Invar402 recommendations. Example need: btc-fees or bitcoin mempool fees. Use this to pick a service, then invar402_check or invar402_verify.",
    schema: RecommendSchema,
  })
  async recommend(args: z.infer<typeof RecommendSchema>): Promise<string> {
    return asText(await this.client.recommend(args));
  }

  @CreateAction({
    name: "invar402_preview",
    description: "Free sample of three Invar402 /verify reports in the paid shape.",
    schema: EmptySchema,
  })
  async preview(_args: z.infer<typeof EmptySchema>): Promise<string> {
    return asText(await this.client.preview());
  }

  @CreateAction({
    name: "invar402_leaderboard",
    description: "Free host-level mean Invar402 scores. Informational, not a 24-hour SLA.",
    schema: LeaderboardSchema,
  })
  async leaderboard(args: z.infer<typeof LeaderboardSchema>): Promise<string> {
    return asText(await this.client.leaderboard(args));
  }

  @CreateAction({
    name: "invar402_check",
    description:
      "Free coarse pre-check for one x402 service by id or url. No trust score. Pass id or url.",
    schema: CheckSchema,
  })
  async check(args: z.infer<typeof CheckSchema>): Promise<string> {
    return asText(await this.client.check(args));
  }

  @CreateAction({
    name: "invar402_trial",
    description:
      "Start or inspect the free Invar402 weekly trial (3 /verify calls per wallet). Returns the exact EIP-191 message to sign with personal_sign. This action does not sign and does not pay.",
    schema: TrialSchema,
  })
  async trial(args: z.infer<typeof TrialSchema>): Promise<string> {
    return asText(await this.client.trial(args));
  }

  @CreateAction({
    name: "invar402_start_trial",
    description:
      "Register an already-signed Invar402 trial. Pass address and the EIP-191 signature of the trial message. This does not pay and does not use the AgentKit wallet.",
    schema: StartTrialSchema,
  })
  async startTrial(args: z.infer<typeof StartTrialSchema>): Promise<string> {
    return asText(await this.client.startTrial(args));
  }

  @CreateAction({
    name: "invar402_verify",
    description:
      "Look up an Invar402 paid-delivery trust record by id or url. By default this does not pay: it returns the $0.002 USDC x402 quote on Base. It settles a payment only if the provider was constructed with payWithX402: true and a host-provided x402Fetch. Prefer invar402_check or a trial token first.",
    schema: VerifySchema,
  })
  async verify(args: z.infer<typeof VerifySchema>): Promise<string> {
    return asText(await this.client.verify(args));
  }
}

export const invar402ActionProvider = (options: Invar402ActionProviderOptions = {}): Invar402ActionProvider =>
  new Invar402ActionProvider(options);
