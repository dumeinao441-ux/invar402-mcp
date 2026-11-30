# Publishing

Nothing has been published yet. Do not run the commands below until Mike has reviewed the dry-run set and given a final yes. Do not put a private key, npm token, or PyPI token in the repo. PyPI publishes through GitHub Actions trusted publishing (OIDC). Never create or store a PyPI API token for this.

Checked again 29 Nov 2026, 11:51 PM PT (America/Los_Angeles): these names were all unpublished (HTTP 404) on npm and PyPI. The npm org `@invar402` does not exist, so unscoped names are used.

## What Mike must do on PyPI first

Both Python packages are new, so add a *pending* trusted publisher for each name at [https://pypi.org/manage/account/publishing/](https://pypi.org/manage/account/publishing/) (Account → Publishing). PyPI pending publishers that share the same owner/repo/workflow must use **different environment names**.

For each of `langchain-invar402` and `invar402-agentkit`, fill in:

- Owner: `dumeinao441-ux`
- Repository: `invar402-mcp`
- Workflow filename: `pypi-publish.yml`
- Environment: `pypi-langchain-invar402` or `pypi-invar402-agentkit` (match the package)
- PyPI Project Name: the package name

A pending publisher does not reserve the name until the first successful upload. After that first publish, PyPI converts it to a normal publisher.

Optional but recommended: in the GitHub repo, create environments with those same two names and require a reviewer before the workflow can publish.

Do not trigger the `pypi-publish` workflow until that setup is done and Mike has said yes.

## npm (JavaScript), after the final yes, on Galactica

`npm whoami` should be `invar402`. Publish the shared client first, then the MCP server, then the plugins (they depend on `invar402-client@^0.1.0`).

```bash
cd /home/dumeinao/invar402-mcp

# Shared client
cd packages/client
npm publish --access public

# MCP server (repo root)
cd ../..
npm publish --access public

# Plugins (dist/ must already be built)
cd packages/agentkit && npm publish --access public
cd ../langchain-js && npm publish --access public
cd ../ai-sdk && npm publish --access public
```

Package names: `invar402-client`, `invar402-mcp`, `invar402-agentkit`, `langchain-invar402`, `invar402-ai-sdk`. All version `0.1.0`.

## PyPI (Python), after the final yes

Do not run `twine upload`. From the GitHub repo (once the pending publishers are set):

- Run the `pypi-publish` workflow via Actions → Run workflow, or
- Push a git tag matching `pypi-v*` (for example `pypi-v0.1.0`)

Package names: `langchain-invar402`, `invar402-agentkit`. Both version `0.1.0`.

## Official MCP registry

After `invar402-mcp` is on npm, use the official MCP publisher with the `server.json` at the repo root (`name`: `io.github.dumeinao441-ux/invar402-mcp`). Do not run `mcp-publisher publish` until that step is separately approved.

## mcp.so config (after npm is live)

```json
{
  "mcpServers": {
    "invar402": {
      "command": "npx",
      "args": ["-y", "invar402-mcp"]
    }
  }
}
```
