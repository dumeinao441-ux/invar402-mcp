// Invar402 HTTP client. Zero dependencies.
// Never holds a wallet or payment key. Never pays unless the developer
// sets payWithX402: true AND passes a host-provided x402Fetch wrapper.
export const VERSION = "0.1.0";
export const DEFAULT_BASE = "https://invar402.com";

const PAYMENT_NOTE =
  "Payment required. This client never pays automatically and never stores keys. " +
  "To settle a paid /verify or /services call, construct the client with payWithX402: true " +
  "and a host-provided x402Fetch (for example wrapFetchWithPayment from @x402/fetch). " +
  "Alternatively, complete a 3-call weekly trial at /trial and pass trialAddress plus trialSignature.";

function trimBase(url) {
  return String(url || DEFAULT_BASE).replace(/\/+$/, "");
}

function isPaymentRequired(status, body) {
  return status === 402 || body?.error === "payment required" || Boolean(body?.x402Version);
}

export function qs(params) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) {
    if (v === undefined || v === null || v === "") continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? "?" + s : "";
}

export class Invar402Client {
  /**
   * @param {object} [options]
   * @param {string} [options.baseUrl]
   * @param {string} [options.userAgent]
   * @param {typeof fetch} [options.fetch]
   * @param {boolean} [options.payWithX402] Default false. Opt-in flag required before any payment.
   * @param {typeof fetch} [options.x402Fetch] Host-provided x402-capable fetch. Never constructed from a private key here.
   * @param {string} [options.trialAddress]
   * @param {string} [options.trialSignature]
   */
  constructor(options = {}) {
    this.baseUrl = trimBase(options.baseUrl);
    this.userAgent = options.userAgent || `invar402-client/${VERSION}`;
    this.fetchFn = options.fetch || globalThis.fetch.bind(globalThis);
    this.payWithX402 = options.payWithX402 === true;
    this.x402Fetch = typeof options.x402Fetch === "function" ? options.x402Fetch : null;
    this.trialAddress = options.trialAddress || null;
    this.trialSignature = options.trialSignature || null;
  }

  canPay() {
    return this.payWithX402 === true && typeof this.x402Fetch === "function";
  }

  paymentBlockReason() {
    if (this.payWithX402 === true && !this.x402Fetch) {
      return "payWithX402 is true, but no x402Fetch was provided. This client will not construct a payer from a wallet or private key; pass a host-provided x402 fetch wrapper.";
    }
    if (this.x402Fetch && this.payWithX402 !== true) {
      return "An x402Fetch wrapper was provided, but payWithX402 is false. Both are required before this client will pay.";
    }
    return "This client is not configured to pay. Pass payWithX402: true and x402Fetch, or use a trial token.";
  }

  /**
   * @param {string} path
   * @param {object} [opts]
   * @param {string} [opts.method]
   * @param {object} [opts.query]
   * @param {any} [opts.body]
   * @param {Record<string,string>} [opts.headers]
   * @param {boolean} [opts.pay] When true, use x402Fetch only if canPay(). Default: canPay() for /verify and /services.
   * @param {boolean} [opts.attachTrial]
   */
  async request(path, opts = {}) {
    const method = (opts.method || "GET").toUpperCase();
    const url = this.baseUrl + path + qs(opts.query);
    const onPaidRoute = /\/(verify|services)$/.test(path);
    const wantPay = opts.pay === true || (opts.pay !== false && onPaidRoute && (this.canPay() || this.payWithX402 === true));
    const usePay = wantPay && this.canPay();
    const fetchFn = usePay ? this.x402Fetch : this.fetchFn;

    const headers = {
      "user-agent": this.userAgent,
      accept: "application/json",
      ...(opts.headers || {}),
    };
    if (opts.attachTrial !== false && this.trialAddress && this.trialSignature) {
      headers["X-Invar402-Trial-Address"] = this.trialAddress;
      headers["X-Invar402-Trial-Signature"] = this.trialSignature;
    }
    let body;
    if (opts.body !== undefined && method !== "GET" && method !== "HEAD") {
      headers["content-type"] = headers["content-type"] || "application/json";
      body = typeof opts.body === "string" ? opts.body : JSON.stringify(opts.body);
    }

    const res = await fetchFn(url, { method, headers, body, redirect: "follow" });
    const text = await res.text();
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { raw: text.slice(0, 2000) };
    }

    const paymentRequired = isPaymentRequired(res.status, parsed);
    const out = {
      status: res.status,
      paymentRequired,
      paid: usePay && !paymentRequired && res.status < 400,
      url,
      body: parsed,
    };

    if (paymentRequired && !usePay) {
      const note = wantPay && !this.canPay()
        ? `${PAYMENT_NOTE} (${this.paymentBlockReason()})`
        : PAYMENT_NOTE;
      out.body = { note, quote: parsed, url };
    }
    return out;
  }

  health() {
    return this.request("/health");
  }

  check(args = {}) {
    if (args.id === undefined && !args.url) {
      return Promise.resolve({
        status: 400,
        paymentRequired: false,
        paid: false,
        url: this.baseUrl + "/check",
        body: { error: "pass id or url" },
      });
    }
    return this.request("/check", { query: { id: args.id, url: args.url } });
  }

  search(args = {}) {
    return this.request("/search", { query: { q: args.q, limit: args.limit } });
  }

  recommend(args = {}) {
    return this.request("/recommend", { query: { need: args.need, limit: args.limit } });
  }

  preview() {
    return this.request("/preview");
  }

  leaderboard(args = {}) {
    return this.request("/leaderboard", { query: { limit: args.limit, offset: args.offset } });
  }

  /** GET /trial challenge. Pass an address to receive the exact message to sign. */
  trial(args = {}) {
    return this.request("/trial", { query: { address: args.address } });
  }

  /** POST /trial with a signature you produced yourself. This is not a payment. */
  startTrial(args = {}) {
    if (!args.address || !args.signature) {
      return Promise.resolve({
        status: 400,
        paymentRequired: false,
        paid: false,
        url: this.baseUrl + "/trial",
        body: { error: "pass address and signature" },
      });
    }
    return this.request("/trial", {
      method: "POST",
      body: { address: args.address, signature: args.signature },
      attachTrial: false,
      pay: false,
    });
  }

  verify(args = {}) {
    if (args.id === undefined && !args.url) {
      return Promise.resolve({
        status: 400,
        paymentRequired: false,
        paid: false,
        url: this.baseUrl + "/verify",
        body: { error: "pass id or url" },
      });
    }
    const pay = args.pay === true ? true : args.pay === false ? false : undefined;
    return this.request("/verify", { query: { id: args.id, url: args.url }, pay });
  }

  services(args = {}) {
    const pay = args.pay === true ? true : args.pay === false ? false : undefined;
    return this.request("/services", {
      query: { category: args.category, level: args.level, q: args.q, limit: args.limit },
      pay,
    });
  }
}

export function createInvar402Client(options) {
  return new Invar402Client(options);
}
