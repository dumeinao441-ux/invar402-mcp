# Publishing

Live as of 30 Nov 2026, 1:17 AM PT (America/Los_Angeles):

- npm `invar402-mcp` `0.1.3` (staged locally; not published until Mike says yes) (includes `mcpName`: `io.github.dumeinao441-ux/invar402-mcp`)
- npm `0.1.0`: `invar402-client`, `invar402-agentkit`, `langchain-invar402`, `invar402-ai-sdk`
- PyPI `0.1.0`: `langchain-invar402`, `invar402-agentkit`

Do not republish an existing version. Do not put a private key, npm token, or PyPI token in the repo. PyPI publishes through GitHub Actions trusted publishing (OIDC). Never create or store a PyPI API token for this. The npm org `@invar402` does not exist, so unscoped names are used. Later releases still need Mike's yes.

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

Package names: `invar402-client`, `invar402-mcp`, `invar402-agentkit`, `langchain-invar402`, `invar402-ai-sdk`. Current versions: `invar402-mcp` `0.1.3` (staged locally, not published), the others `0.1.0`. Official MCP registry is still `0.1.2` until a separate yes. Bump before a later publish.

## PyPI (Python), after the final yes

Do not run `twine upload`. From the GitHub repo (once the pending publishers are set):

- Run the `pypi-publish` workflow via Actions → Run workflow, or
- Push a git tag matching `pypi-v*` (for example `pypi-v0.1.0`)

Package names: `langchain-invar402`, `invar402-agentkit`. Both version `0.1.0`.

## Official MCP registry

`server.json` at the repo root uses `name`: `io.github.dumeinao441-ux/invar402-mcp`. First publish of `0.1.1` to the official registry was approved 30 Nov 2026. Later versions still need a separate yes. Install `mcp-publisher` in user space and authenticate with `mcp-publisher login github`.

## mcp.so config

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
