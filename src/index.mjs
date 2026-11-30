#!/usr/bin/env node
// Invar402 MCP server (stdio, JSON-RPC). Zero dependencies.
// Never pays. Never reads a wallet or API key. 402 quotes are returned in-band.
import { Buffer } from "node:buffer";
import { stdin, stdout, stderr } from "node:process";

const VERSION = "0.1.1";
const BASE = (process.env.INVAR402_BASE || "https://invar402.com").replace(/\/+$/, "");
const LABEL = process.env.INVAR402_LABEL || "invar402-mcp";
const UA = `invar402-mcp/${VERSION} (${LABEL})`;

const TOOLS = [
  { name: "health", description: "Worker health and catalog stats.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "check", description: "Free coarse pre-check for one service by id or url. No trust score.", inputSchema: { type: "object", properties: { id: { type: "integer" }, url: { type: "string" } }, additionalProperties: false } },
  { name: "search", description: "Free keyword search over the rated catalog.", inputSchema: { type: "object", properties: { q: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 25 } }, required: ["q"], additionalProperties: false } },
  { name: "recommend", description: "Free need-based service recommendations.", inputSchema: { type: "object", properties: { need: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 10 } }, required: ["need"], additionalProperties: false } },
  { name: "preview", description: "Free sample of three full /verify reports.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "leaderboard", description: "Free host-level mean scores.", inputSchema: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 100 }, offset: { type: "integer", minimum: 0 } }, additionalProperties: false } },
  { name: "rankings", description: "Free category rankings. Omit category to list categories and the top service in each. Pass category (for example crypto-price, weather, or fx) for a ranked list sorted by paid-delivery result then grade.", inputSchema: { type: "object", properties: { category: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 50 }, offset: { type: "integer", minimum: 0 } }, additionalProperties: false } },
  { name: "compare", description: "Free price-vs-quality compare of similar services. Pass id, q, or category. Returns price, grade, delivery status, and a value_pick.", inputSchema: { type: "object", properties: { id: { type: "integer" }, q: { type: "string" }, category: { type: "string" }, limit: { type: "integer", minimum: 2, maximum: 10 } }, additionalProperties: false } },
  { name: "verify", description: "Unpaid GET /verify. If payment is required, returns the 402 quote; this server never pays.", inputSchema: { type: "object", properties: { id: { type: "integer" }, url: { type: "string" } }, additionalProperties: false } },
  { name: "services", description: "Unpaid GET /services. If payment is required, returns the 402 quote; this server never pays.", inputSchema: { type: "object", properties: { category: { type: "string" }, level: { type: "string" }, q: { type: "string" }, limit: { type: "integer" } }, additionalProperties: false } },
  { name: "verify_bulk", description: "Unpaid GET /verify/bulk for up to 20 catalog ids. If payment is required, returns the 402 quote; this server never pays.", inputSchema: { type: "object", properties: { ids: { type: "string", description: "Comma-separated catalog ids, e.g. 19,14,58" } }, required: ["ids"], additionalProperties: false } },
  { name: "watch_create", description: "Create a free grade-drop watchlist. Pass ids (comma-separated or array) and an optional threshold grade (A-F). Returns a 30-day token. This server never pays and stores no keys.", inputSchema: { type: "object", properties: { ids: { type: "string", description: "Comma-separated catalog ids, e.g. 19,14,58" }, threshold: { type: "string", description: "Optional grade A, B, C, D, or F" } }, required: ["ids"], additionalProperties: false } },
  { name: "watch_changes", description: "Poll grade changes on a watchlist since the last poll. Pass the token from watch_create. This server never pays.", inputSchema: { type: "object", properties: { token: { type: "string" } }, required: ["token"], additionalProperties: false } },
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
