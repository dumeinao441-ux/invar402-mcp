// Interop test: official MCP SDK Client + StdioClientTransport.
// Installs the SDK into a temp directory; never adds it to repo dependencies.
// Labeled seed/test. Uses a local mock HTTP server.
import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..");
const bin = join(repoRoot, "bin/invar402-mcp.js");

function startMock() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, "http://127.0.0.1");
      res.writeHead(200, { "content-type": "application/json" });
      if (url.pathname === "/health") {
        return res.end(JSON.stringify({ ok: true, service: "Invar402", seed: "test" }));
      }
      if (url.pathname === "/search") {
        return res.end(JSON.stringify({
          count: 1,
          q: url.searchParams.get("q"),
          services: [{ id: 19, name: "demo", grade: "A", verify: "/verify?id=19" }],
        }));
      }
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "not_found" }));
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

const sdkDir = await mkdtemp(join(tmpdir(), "invar402-mcp-sdk-"));
const mock = await startMock();
const base = "http://127.0.0.1:" + mock.address().port;
let client;

try {
  await writeFile(join(sdkDir, "package.json"), JSON.stringify({
    name: "invar402-mcp-sdk-interop",
    private: true,
    type: "module",
  }));
  const npm = spawn("npm", ["install", "--no-fund", "--no-audit", "@modelcontextprotocol/sdk"], {
    cwd: sdkDir,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, NPM_CONFIG_UPDATE_NOTIFIER: "false" },
  });
  let npmOut = "";
  let npmErr = "";
  npm.stdout.on("data", (c) => { npmOut += c; });
  npm.stderr.on("data", (c) => { npmErr += c; });
  const npmCode = await new Promise((resolve) => npm.on("close", resolve));
  if (npmCode !== 0) {
    throw new Error("npm install @modelcontextprotocol/sdk failed (" + npmCode + "): " + npmErr);
  }

  const require = createRequire(join(sdkDir, "package.json"));
  const sdkPkg = JSON.parse(await readFile(join(sdkDir, "node_modules/@modelcontextprotocol/sdk/package.json"), "utf8"));
  const sdkVersion = sdkPkg.version;

  const clientMod = await import(pathToFileURL(require.resolve("@modelcontextprotocol/sdk/client/index.js")).href);
  const stdioMod = await import(pathToFileURL(require.resolve("@modelcontextprotocol/sdk/client/stdio.js")).href);
  const { Client } = clientMod;
  const { StdioClientTransport } = stdioMod;

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [bin],
    env: { ...process.env, INVAR402_BASE: base, INVAR402_LABEL: "seed/test" },
    stderr: "pipe",
  });

  client = new Client({ name: "invar402-mcp-sdk-interop", version: "0" });
  await client.connect(transport);

  const listed = await client.listTools();
  const names = listed.tools.map((t) => t.name);
  assert.ok(names.includes("health"), "missing health");
  assert.ok(names.includes("search"), "missing search");

  const health = await client.callTool({ name: "health", arguments: {} });
  const healthText = health.content.map((c) => c.text || "").join("\n");
  assert.match(healthText, /"ok": true/);

  const search = await client.callTool({ name: "search", arguments: { q: "btc" } });
  const searchText = search.content.map((c) => c.text || "").join("\n");
  assert.match(searchText, /"id": 19/);

  console.log("ok    official @modelcontextprotocol/sdk@" + sdkVersion + " Client + StdioClientTransport: connect, listTools, health, search");
} finally {
  try { if (client) await client.close(); } catch {}
  mock.close();
  await rm(sdkDir, { recursive: true, force: true });
}
