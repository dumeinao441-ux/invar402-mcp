export const VERSION: string;
export const DEFAULT_BASE: string;

export function qs(params?: Record<string, unknown>): string;

export type Invar402RequestResult<T = unknown> = {
  status: number;
  paymentRequired: boolean;
  paid: boolean;
  url: string;
  body: T;
};

export type Invar402ClientOptions = {
  baseUrl?: string;
  userAgent?: string;
  fetch?: typeof fetch;
  /** Default false. Both this flag and x402Fetch are required before any payment. */
  payWithX402?: boolean;
  /** Host-provided x402-capable fetch. Never pass a private key to this package. */
  x402Fetch?: typeof fetch;
  trialAddress?: string;
  trialSignature?: string;
};

export type IdOrUrl = { id?: number | string; url?: string };
export type PayOpt = { pay?: boolean };

export class Invar402Client {
  baseUrl: string;
  userAgent: string;
  payWithX402: boolean;
  constructor(options?: Invar402ClientOptions);
  canPay(): boolean;
  paymentBlockReason(): string;
  request(path: string, opts?: {
    method?: string;
    query?: Record<string, unknown>;
    body?: unknown;
    headers?: Record<string, string>;
    pay?: boolean;
    attachTrial?: boolean;
  }): Promise<Invar402RequestResult>;
  health(): Promise<Invar402RequestResult>;
  check(args?: IdOrUrl): Promise<Invar402RequestResult>;
  search(args: { q: string; limit?: number }): Promise<Invar402RequestResult>;
  recommend(args: { need: string; limit?: number }): Promise<Invar402RequestResult>;
  preview(): Promise<Invar402RequestResult>;
  leaderboard(args?: { limit?: number; offset?: number }): Promise<Invar402RequestResult>;
  trial(args?: { address?: string }): Promise<Invar402RequestResult>;
  startTrial(args: { address: string; signature: string }): Promise<Invar402RequestResult>;
  verify(args: IdOrUrl & PayOpt): Promise<Invar402RequestResult>;
  services(args?: { category?: string; level?: string; q?: string; limit?: number } & PayOpt): Promise<Invar402RequestResult>;
}

export function createInvar402Client(options?: Invar402ClientOptions): Invar402Client;
