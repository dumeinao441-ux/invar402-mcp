#!/usr/bin/env node
// Invar402 MCP server (stdio, JSON-RPC). Zero dependencies.
// Never pays. Never reads a wallet or API key. 402 quotes are returned in-band.
import { Buffer } from "node:buffer";
import { stdin, stdout, stderr } from "node:process";

const VERSION = "0.1.3";
const BASE = (process.env.INVAR402_BASE || "https://invar402.com").replace(/\/+$/, "");
const LABEL = process.env.INVAR402_LABEL || "invar402-mcp";
const UA = `invar402-mcp/${VERSION} (${LABEL})`;

const TOOLS = [
  { name: "health", description: "Free liveness and catalog stats for the Invar402 API. Use this to confirm the service is up and to read catalog counts; it is not a lookup of one service (use check, search, or rankings for that). No input parameters. Returns ok, service, version, mode, network (eip155:8453, Base), live, payments (whether the API accepts x402 payment; this MCP server never pays or stores keys), services_scored, services_paid_checked, paid_checks_settled, ledger_verified, snapshot_built_at, and data_version.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "check", description: "Free coarse pre-check of one service in the rated catalog, by catalog id or service url. Use this to see whether a URL is known and whether recent unpaid probes reached it. It does not return a trust score, grade, or paid-delivery breakdown; use verify for the full record (that route requires payment, and this server never pays) or search to find catalog ids. Pass id, url, or both. If neither is passed, the tool returns HTTP 400. Returns known, id when found, last_checked (null if never checked), last_status (up, down, or unknown), sample_count, a one-line reason, an optional verify path and price_usdc, and a note that this is a coarse pre-check only. This server never pays and stores no keys.", inputSchema: { type: "object", properties: { id: { type: "integer", description: "Catalog id of one rated service. Pass id, url, or both." }, url: { type: "string", description: "Service URL (scheme and query optional). Pass id, url, or both." } }, additionalProperties: false } },
  { name: "search", description: "Free keyword search over the rated catalog. Use this to find services by a substring of name, URL, or category (for example q=btc-fees or q=mempool). For a plain-language need such as bitcoin mempool fees, prefer recommend. For a ranked category list, use rankings. Inputs: q (required string, at least 2 characters) and optional limit (integer 1-25, default 25). Returns count, the query, and services with id, name, url, category, grade, verification_level, last_checked, and a verify path. Grades and last-checked times only; no trust score or delivery evidence. An empty or missing q returns HTTP 400. This server never pays and stores no keys.", inputSchema: { type: "object", properties: { q: { type: "string", description: "Substring of name, URL, or category, at least 2 characters. Examples: btc-fees, mempool, crypto-price." }, limit: { type: "integer", minimum: 1, maximum: 25, description: "Maximum hits to return, 1-25, default 25." } }, required: ["q"], additionalProperties: false } },
  { name: "recommend", description: "Free need-based recommendations from the rated catalog. Use this when you have a plain-language need (for example need=btc-fees, need=btc-price, or need=bitcoin mempool fees). Use search for an exact name or URL substring, and rankings or compare for category-wide lists. Inputs: need (required string) and optional limit (integer 1-10, default 5). Returns the need, count, and services with id, name, url, category, price_usdc, grade, verdict, verification_level, recommendation (proceed, caution, avoid, parameterize, unverified, not-payable, or free), last_checked, a lexical relevance score, and a verify path. Relevance is lexical, with a preference for services Invar402 has paid and checked against reference data. Empty results are not charged. This server never pays and stores no keys.", inputSchema: { type: "object", properties: { need: { type: "string", description: "Plain-language need. Examples: btc-fees, btc-price, bitcoin mempool fees." }, limit: { type: "integer", minimum: 1, maximum: 10, description: "Maximum recommendations, 1-10, default 5." } }, required: ["need"], additionalProperties: false } },
  { name: "preview", description: "Free sample of three full /verify reports.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "leaderboard", description: "Free host-level mean scores across rated endpoints, not a per-service ranking (use rankings for a category ranking, or compare for a price-vs-quality set). Inputs: optional limit (integer 1-100, default 25) and optional offset (integer, minimum 0, default 0). Returns count, offset, limit, total, and hosts with host, mean score, endpoints, paid_checked, and grade, plus a note that the list is informational and not a 24-hour SLA. This server never pays and stores no keys.", inputSchema: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 100, description: "Page size, 1-100, default 25." }, offset: { type: "integer", minimum: 0, description: "Number of hosts to skip, minimum 0, default 0." } }, additionalProperties: false } },
  { name: "rankings", description: "Free category rankings. Omit category to list categories and the top service in each. Pass category (for example crypto-price, weather, or fx) for a ranked list sorted by paid-delivery result then grade.", inputSchema: { type: "object", properties: { category: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 50 }, offset: { type: "integer", minimum: 0 } }, additionalProperties: false } },
  { name: "compare", description: "Free price-vs-quality compare of similar services, with a value_pick. Use this to line up peers by price, grade, and delivery status. Use rankings for a full category ranking, and search or recommend to find a starting service. Pass id, q, or category. If none is passed, the tool returns HTTP 400. Optional limit (integer 2-10, default 5). Returns matched total, items (price_usdc, grade, trust_score, delivery_status, recommendation, role, and a value_pick flag), and value_pick (id, reason, verify). value_pick is the highest grade among services Invar402 paid and matched to reference data, at the lowest price in this set, skipping failed delivery when a better option exists. Informational; not a 24-hour SLA. This server never pays and stores no keys.", inputSchema: { type: "object", properties: { id: { type: "integer", description: "Catalog id of the service to compare against. Pass id, q, or category." }, q: { type: "string", description: "Keyword or category alias, for example bitcoin mempool fees. Pass id, q, or category." }, category: { type: "string", description: "Category slug such as crypto-price, fx, or mempool. Pass id, q, or category." }, limit: { type: "integer", minimum: 2, maximum: 10, description: "Number of services to compare, 2-10, default 5." } }, additionalProperties: false } },
  { name: "verify", description: "Unpaid GET /verify for the full trust record of one catalog service. Pass id (integer catalog id) or url (service URL; scheme and query optional). If neither is passed, the tool returns HTTP 400. The live route costs $0.002 USDC via x402 on Base. This MCP server never pays, never stores keys, and never attaches a trial token, so a typical response is HTTP 402 with the x402 quote (amount, asset, network, payTo) wrapped in a note. A paying x402 client or a trial token is required for the full record (trust_score, grade, verdict, recommendation, reasons, breakdown, delivery evidence, last_checked, probe_count, and receipt links when present). Use check for a free coarse pre-check with no trust score, preview for three sample full reports, or verify_bulk for up to 20 ids (also unpaid here; bulk is a separate paid route).", inputSchema: { type: "object", properties: { id: { type: "integer", description: "Catalog id. Pass id, url, or both." }, url: { type: "string", description: "Service URL (scheme and query optional). Pass id, url, or both." } }, additionalProperties: false } },
  { name: "pick", description: "Unpaid GET /recommend/pick for up to three x402 data services that fit a plain-language need, each with its full trust record. Pass need (required string). Optional: limit (integer 1-3, default 3), max_price, and paid_only. Shares the 10 free checks per UTC day with verify; after that the live route costs $0.005 USDC via x402 on Base. This MCP server never pays and stores no keys, so a typical paid response is HTTP 402 with the x402 quote wrapped in a note. A search with no match is not charged. Use recommend for the free short list without full trust records.", inputSchema: { type: "object", properties: { need: { type: "string", description: "Plain-language need. Examples: btc-fees, bitcoin mempool fees." }, limit: { type: "integer", minimum: 1, maximum: 3, description: "Maximum services to return, 1-3, default 3." }, max_price: { type: "number", description: "Optional maximum quoted price in USDC." }, paid_only: { type: "boolean", description: "If true, only include services Invar402 has paid and checked." } }, required: ["need"], additionalProperties: false } },
  { name: "services", description: "Unpaid GET /services for a ranked list of catalog services. The live route costs $0.002 USDC via x402 on Base. This MCP server never pays and stores no keys, so a typical response is HTTP 402 with the x402 quote wrapped in a note. Use this when a paying client needs a filtered ranked list; for free discovery use search, recommend, rankings, or compare. Optional inputs: category (for example fx, crypto-price, mempool, equities, or onchain), level (paid, the API default, meaning services Invar402 has paid and checked, or all), q (substring of name or URL), and limit (the API accepts 1-50, default 10). This tool does not attach payment.", inputSchema: { type: "object", properties: { category: { type: "string", description: "Category filter, for example fx, crypto-price, mempool, equities, or onchain." }, level: { type: "string", description: "paid (API default: services Invar402 has paid and checked) or all." }, q: { type: "string", description: "Substring of name or URL." }, limit: { type: "integer", description: "Page size. The API accepts 1-50, default 10." } }, additionalProperties: false } },
  { name: "verify_bulk", description: "Unpaid GET /verify/bulk for up to 20 catalog ids. If payment is required, returns the 402 quote; this server never pays.", inputSchema: { type: "object", properties: { ids: { type: "string", description: "Comma-separated catalog ids, e.g. 19,14,58" } }, required: ["ids"], additionalProperties: false } },
  { name: "watch_create", description: "Create a free grade-drop watchlist. Pass ids (comma-separated or array) and an optional threshold grade (A-F). Returns a 30-day token. This server never pays and stores no keys.", inputSchema: { type: "object", properties: { ids: { type: "string", description: "Comma-separated catalog ids, e.g. 19,14,58" }, threshold: { type: "string", description: "Optional grade A, B, C, D, or F" } }, required: ["ids"], additionalProperties: false } },
  { name: "watch_changes", description: "Poll grade changes on a free watchlist since the last poll. Use watch_create first to get a 30-day token; this tool only reads changes and does not create a list. Input: token (required string returned by watch_create). Returns count, dropped_count, and changes with fields such as old_grade, new_grade, direction, and reason. If a threshold was set on create, drops at or below that grade and recoveries from it are included. Free and rate-limited. Webhooks are not offered. This server never pays and stores no keys.", inputSchema: { type: "object", properties: { token: { type: "string", description: "Watch token returned by watch_create." } }, required: ["token"], additionalProperties: false } },
  { name: "get_history", description: "Free daily score and uptime history for one catalog service. Pass id and optional days (1-90, default 30). Days with no stored observation are null. data_since is the first stored day for that service. This server never pays.", inputSchema: { type: "object", properties: { id: { type: "integer" }, days: { type: "integer", minimum: 1, maximum: 90 } }, required: ["id"], additionalProperties: false } },
  { name: "seller_selfcheck", description: "Free unpaid seller self-check of one https x402 endpoint. Reports reachability, latency, HTTP 402, quote validity, CDP/Bazaar pitfalls, and catalog grade. This server never pays and never follows a payment.", inputSchema: { type: "object", properties: { url: { type: "string", description: "Absolute https URL of the seller endpoint" } }, required: ["url"], additionalProperties: false } },
];

function qs(params) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) {
    if (v === undefined || v === null || v === "") continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? "?" + s : "";
}

async function postJson(path, payload) {
  const url = BASE + path;
  const res = await fetch(url, { method: "POST", headers: { "user-agent": UA, accept: "application/json", "content-type": "application/json" }, body: JSON.stringify(payload || {}), redirect: "follow" });
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = { raw: text.slice(0, 2000) }; }
  return { status: res.status, paymentRequired: false, body, url };
}

async function getJson(path) {
  const url = BASE + path;
  const res = await fetch(url, { headers: { "user-agent": UA, accept: "application/json" }, redirect: "follow" });
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = { raw: text.slice(0, 2000) }; }
  const paymentRequired = res.status === 402 || body?.error === "payment required" || body?.x402Version;
  return { status: res.status, paymentRequired, body, url };
}

function toolText(obj) {
  return JSON.stringify(obj, null, 2);
}

async function callTool(name, args) {
  args = args || {};
  if (name === "health") return getJson("/health");
  if (name === "check") {
    if (args.id === undefined && !args.url) return { status: 400, paymentRequired: false, body: { error: "pass id or url" }, url: BASE + "/check" };
    return getJson("/check" + qs({ id: args.id, url: args.url }));
  }
  if (name === "search") return getJson("/search" + qs({ q: args.q, limit: args.limit }));
  if (name === "recommend") return getJson("/recommend" + qs({ need: args.need, limit: args.limit }));
  if (name === "preview") return getJson("/preview");
  if (name === "leaderboard") return getJson("/leaderboard" + qs({ limit: args.limit, offset: args.offset }));
  if (name === "rankings") return getJson("/rankings" + qs({ category: args.category, limit: args.limit, offset: args.offset }));
  if (name === "compare") {
    if (args.id === undefined && !args.q && !args.category) return { status: 400, paymentRequired: false, body: { error: "pass id, q, or category" }, url: BASE + "/compare" };
    return getJson("/compare" + qs({ id: args.id, q: args.q, category: args.category, limit: args.limit }));
  }
  if (name === "verify") {
    if (args.id === undefined && !args.url) return { status: 400, paymentRequired: false, body: { error: "pass id or url" }, url: BASE + "/verify" };
    const out = await getJson("/verify" + qs({ id: args.id, url: args.url }));
    if (out.paymentRequired) {
      out.body = { note: "Payment required. This MCP server never pays or stores keys. Use an x402 client or a trial token if you want the full record.", quote: out.body, url: out.url };
    }
    return out;
  }
  if (name === "pick") {
    if (!args.need) return { status: 400, paymentRequired: false, body: { error: "pass need" }, url: BASE + "/recommend/pick" };
    const paidOnly = (args.paid_only === true || args.paid_only === 1 || args.paid_only === "1" || args.paid_only === "true") ? "1" : (args.paid_only === false || args.paid_only === 0 || args.paid_only === "0" || args.paid_only === "false") ? "0" : undefined;
    const out = await getJson("/recommend/pick" + qs({ need: args.need, limit: args.limit, max_price: args.max_price, paid_only: paidOnly }));
    if (out.paymentRequired) {
      out.body = { note: "Payment required. This MCP server never pays or stores keys. Use an x402 client or a trial token if you want the full pick. A search with no match is not charged.", quote: out.body, url: out.url };
    }
    return out;
  }
  if (name === "services") {
    const out = await getJson("/services" + qs({ category: args.category, level: args.level, q: args.q, limit: args.limit }));
    if (out.paymentRequired) {
      out.body = { note: "Payment required. This MCP server never pays or stores keys.", quote: out.body, url: out.url };
    }
    return out;
  }
  if (name === "verify_bulk") {
    if (!args.ids) return { status: 400, paymentRequired: false, body: { error: "pass ids" }, url: BASE + "/verify/bulk" };
    const out = await getJson("/verify/bulk" + qs({ ids: args.ids }));
    if (out.paymentRequired) {
      out.body = { note: "Payment required. This MCP server never pays or stores keys. Use an x402 client if you want the bulk record.", quote: out.body, url: out.url };
    }
    return out;
  }
  if (name === "watch_create") {
    if (!args.ids) return { status: 400, paymentRequired: false, body: { error: "pass ids" }, url: BASE + "/watch" };
    const ids = String(args.ids).split(/[,\s]+/).filter(Boolean).map((x) => (/^\d+$/.test(x) ? Number(x) : x));
    return postJson("/watch", { ids, threshold: args.threshold });
  }
  if (name === "watch_changes") {
    if (!args.token) return { status: 400, paymentRequired: false, body: { error: "pass token" }, url: BASE + "/watch" };
    return getJson("/watch/" + encodeURIComponent(args.token) + "/changes");
  }
  if (name === "get_history") {
    if (args.id === undefined) return { status: 400, paymentRequired: false, body: { error: "pass id" }, url: BASE + "/history" };
    return getJson("/history" + qs({ id: args.id, days: args.days }));
  }
  if (name === "seller_selfcheck") {
    if (!args.url) return { status: 400, paymentRequired: false, body: { error: "pass url" }, url: BASE + "/selfcheck" };
    return getJson("/selfcheck" + qs({ url: args.url }));
  }
  return { status: 404, paymentRequired: false, body: { error: "unknown_tool", name }, url: null };
}

function resultPayload(id, result) { return { jsonrpc: "2.0", id, result }; }
function errorPayload(id, code, message) { return { jsonrpc: "2.0", id, error: { code, message } }; }

async function handle(msg) {
  const { id, method, params } = msg;
  if (method === "initialize") {
    return resultPayload(id, {
      protocolVersion: (params && params.protocolVersion) || "2024-11-05",
      serverInfo: { name: "invar402-mcp", version: VERSION },
      capabilities: { tools: {} },
    });
  }
  if (method === "notifications/initialized" || method === "initialized") return null;
  if (method === "ping") return resultPayload(id, {});
  if (method === "tools/list") return resultPayload(id, { tools: TOOLS });
  if (method === "tools/call") {
    const name = params && params.name;
    const args = (params && params.arguments) || {};
    if (!TOOLS.some((t) => t.name === name)) {
      return resultPayload(id, { content: [{ type: "text", text: toolText({ error: "unknown_tool", name }) }], isError: true });
    }
    const out = await callTool(name, args);
    return resultPayload(id, {
      content: [{ type: "text", text: toolText({ status: out.status, paymentRequired: out.paymentRequired, url: out.url, body: out.body }) }],
      isError: out.status >= 500,
    });
  }
  if (id === undefined) return null;
  return errorPayload(id, -32601, "Method not found: " + method);
}

// MCP stdio is newline-delimited JSON (one JSON message per line).
// Content-Length output is used only if the client's first message used it.
let buf = Buffer.alloc(0);
let framingDecided = false;
let useContentLength = false;

function setFraming(isContentLength) {
  if (!framingDecided) {
    useContentLength = isContentLength;
    framingDecided = true;
  }
}

function writeMsg(obj) {
  const body = Buffer.from(JSON.stringify(obj), "utf8");
  if (useContentLength) {
    stdout.write("Content-Length: " + body.length + "\r\n\r\n");
    stdout.write(body);
  } else {
    stdout.write(body);
    stdout.write("\n");
  }
}

function startsWithContentLengthHeader(buffer) {
  const peek = buffer.toString("utf8", 0, Math.min(buffer.length, 32));
  return /^Content-Length:/i.test(peek);
}

function consume() {
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const headerEnd = buf.indexOf("\r\n\r\n");
    if (headerEnd !== -1) {
      const header = buf.slice(0, headerEnd).toString("utf8");
      const m = header.match(/Content-Length:\s*(\d+)/i);
      if (!m) { buf = buf.slice(headerEnd + 4); continue; }
      const len = Number(m[1]);
      const start = headerEnd + 4;
      if (buf.length < start + len) return;
      const raw = buf.slice(start, start + len).toString("utf8");
      buf = buf.slice(start + len);
      setFraming(true);
      dispatch(raw);
      continue;
    }
    // Incomplete Content-Length header: wait, do not treat as a JSON line.
    if (startsWithContentLengthHeader(buf)) return;
    const nl = buf.indexOf("\n");
    if (nl === -1) return;
    const line = buf.slice(0, nl).toString("utf8").trim();
    buf = buf.slice(nl + 1);
    if (!line) continue;
    setFraming(false);
    dispatch(line);
  }
}

async function dispatch(raw) {
  let msg;
  try { msg = JSON.parse(raw); } catch (e) {
    writeMsg(errorPayload(null, -32700, "Parse error"));
    return;
  }
  try {
    const reply = await handle(msg);
    if (reply) writeMsg(reply);
  } catch (e) {
    stderr.write(String((e && e.stack) || e) + "\n");
    if (msg && msg.id !== undefined) writeMsg(errorPayload(msg.id, -32603, "Internal error"));
  }
}

stdin.on("data", (chunk) => { buf = Buffer.concat([buf, chunk]); consume(); });
stdin.on("end", () => process.exit(0));
