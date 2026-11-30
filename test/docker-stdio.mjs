// Build the repo Dockerfile with docker or podman and speak NDJSON MCP over stdio.
// Labeled seed/test. Skips only if neither container tool is available.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..");

function which(cmd) {
  const r = spawnSync("sh", ["-c", "command -v " + cmd], { encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : "";
}

const engine = which("docker") || which("podman");
if (!engine) {
  console.log("skip  docker/podman not installed; Dockerfile not built in this environment");
  process.exit(0);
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
        reject(new Error("Docker image used Content-Length output: " + text.slice(0, 200)));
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
    setTimeout(() => reject(new Error("timeout waiting for " + msg.method)), 15000);
  });
}

const image = "invar402-mcp:local-test";
await run(engine, ["build", "-t", image, repoRoot], { label: engine + " build", cwd: repoRoot });

const container = "invar402-mcp-stdio-test";
try { spawnSync(engine, ["rm", "-f", container], { encoding: "utf8" }); } catch {}
const child = spawn(engine, ["run", "--rm", "-i", "--name", container, image], {
  stdio: ["pipe", "pipe", "pipe"],
});
let stderr = "";
child.stderr.on("data", (c) => { stderr += c; });

function stopContainer() {
  try { if (child.stdin) child.stdin.end(); } catch {}
  try { spawnSync(engine, ["rm", "-f", container], { encoding: "utf8", timeout: 20000 }); } catch {}
  try { child.kill("SIGTERM"); } catch {}
}

try {
  const init = await rpcNdjson(child, {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "docker-stdio", version: "0" } },
  });
  assert.equal(init.result.serverInfo.name, "invar402-mcp");
  assert.equal(init.result.serverInfo.version, "0.1.1");
  const listed = await rpcNdjson(child, { jsonrpc: "2.0", id: 2, method: "tools/list" });
  const names = listed.result.tools.map((t) => t.name);
  assert.ok(names.includes("health") && names.includes("search"), "missing tools: " + names.join(","));
  if (stderr.trim()) {
    assert.doesNotMatch(stderr, /CDP_API|PRIVATE_KEY|WALLET_PRIVATE_KEY/);
  }
  console.log("ok    " + engine + " build + run --rm -i " + image + " (NDJSON initialize + tools/list)");
} finally {
  stopContainer();
}
