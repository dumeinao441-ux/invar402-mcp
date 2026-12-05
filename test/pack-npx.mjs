// Pack the root package and exercise the published bin via npx from a clean temp dir.
// Labeled seed/test. Uses a local mock HTTP server.
import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..");

function startMock() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, "http://127.0.0.1");
      res.writeHead(200, { "content-type": "application/json" });
      if (url.pathname === "/health") {
        return res.end(JSON.stringify({ ok: true, service: "Invar402", seed: "test" }));
      }
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "not_found" }));
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { ...opts, stdio: opts.stdio || ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    if (child.stdout) child.stdout.on("data", (c) => { stdout += c; });
    if (child.stderr) child.stderr.on("data", (c) => { stderr += c; });
    child.on("close", (code) => {
      if (code !== 0) reject(new Error((opts.label || cmd) + " exited " + code + "\n" + stderr + "\n" + stdout));
      else resolve({ stdout, stderr });
    });
  });
}

function rpcNdjson(child, msg) {
  return new Promise((resolve, reject) => {
    let buf = Buffer.alloc(0);
    const onData = (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      const text = buf.toString("utf8");
      if (/Content-Length:/i.test(text)) {
        child.stdout.off("data", onData);
        reject(new Error("npx bin used Content-Length output: " + text.slice(0, 200)));
        return;
      }
      const nl = buf.indexOf("\n");
      if (nl === -1) return;
      const line = buf.slice(0, nl).toString("utf8").trim();
      child.stdout.off("data", onData);
      try { resolve(JSON.parse(line)); }
      catch (e) { reject(e); }
    };
    child.stdout.on("data", onData);
    child.stdin.write(JSON.stringify(msg) + "\n");
    setTimeout(() => reject(new Error("timeout waiting for " + msg.method)), 8000);
  });
}

const packDir = await mkdtemp(join(tmpdir(), "invar402-mcp-pack-"));
const installDir = await mkdtemp(join(tmpdir(), "invar402-mcp-npx-"));
const mock = await startMock();
const base = "http://127.0.0.1:" + mock.address().port;
let child;

try {
  await run("npm", ["pack", "--pack-destination", packDir], { cwd: repoRoot, label: "npm pack" });
  const files = (await readdir(packDir)).filter((f) => f.endsWith(".tgz"));
  assert.equal(files.length, 1, "expected one tarball, got " + files.join(", "));
  assert.ok(files[0].includes("0.1.3"), "tarball name should include 0.1.3: " + files[0]);
  const tarball = join(packDir, files[0]);

  await writeFile(join(installDir, "package.json"), JSON.stringify({
    name: "invar402-mcp-npx-test",
    private: true,
  }));
  await run("npm", ["install", "--no-fund", "--no-audit", tarball], {
    cwd: installDir,
    label: "npm install tarball",
  });

  child = spawn("npx", ["--no-install", "invar402-mcp"], {
    cwd: installDir,
    env: { ...process.env, INVAR402_BASE: base, INVAR402_LABEL: "seed/test" },
    stdio: ["pipe", "pipe", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", (c) => { stderr += c; });

  const init = await rpcNdjson(child, {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "pack-npx", version: "0" } },
  });
  assert.equal(init.result.serverInfo.name, "invar402-mcp");
  assert.equal(init.result.serverInfo.version, "0.1.3");
  const health = await rpcNdjson(child, {
    jsonrpc: "2.0",
    id: 2,
    method: "tools/call",
    params: { name: "health", arguments: {} },
  });
  assert.match(health.result.content[0].text, /"ok": true/);
  if (stderr.trim()) {
    // Logs may go to stderr; they must not look like leaked secrets.
    assert.doesNotMatch(stderr, /CDP_API|PRIVATE_KEY|WALLET_PRIVATE_KEY/);
  }
  console.log("ok    npm pack " + files[0] + " + npx invar402-mcp from a clean temp dir (NDJSON initialize + health)");
} finally {
  try { if (child) child.kill(); } catch {}
  mock.close();
  await rm(packDir, { recursive: true, force: true });
  await rm(installDir, { recursive: true, force: true });
}
