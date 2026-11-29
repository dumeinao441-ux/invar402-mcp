# Publishing (do not run until npm and PyPI accounts are ready)

Nothing in this repository has been published yet. These are the exact commands to run after you are logged in. Publish the shared JS client first, then the plugins. Do not put a private key, npm token, or PyPI token in the repo.

Before the plugin publishes, change each plugin `package.json` dependency from `"invar402-client": "file:../client"` to `"invar402-client": "^0.1.0"`.

Checked 29 Nov 2026, about 2:05 PM PT (America/Los_Angeles): these names were all unpublished (HTTP 404) on npm and PyPI. The npm org `@invar402` does not exist, so unscoped names are used. Optional scoped names can be added later if you create that org.

## npm (javascript)

```bash
# 1. Create a free account at https://www.npmjs.com/signup
# 2. On Galactica:
npm login
cd /path/to/invar402-mcp

# Shared client
cd packages/client
npm publish --access public

# MCP server (repo root)
cd ../..
npm publish --access public

# AgentKit, LangChain JS, Vercel AI SDK
# (after switching file:../client to ^0.1.0 and npm run build)
cd packages/agentkit && npm publish --access public
cd ../langchain-js && npm publish --access public
cd ../ai-sdk && npm publish --access public
```

Package names:

- `invar402-mcp`
- `invar402-client`
- `invar402-agentkit`
- `langchain-invar402`
- `invar402-ai-sdk`

## PyPI (python)

```bash
# 1. Create a free account at https://pypi.org/account/register/
# 2. pip install build twine
# 3. On Galactica:

cd packages/langchain-py
python3 -m build
python3 -m twine upload dist/*

cd ../agentkit-py
python3 -m build
python3 -m twine upload dist/*
```

Package names:

- `langchain-invar402`
- `invar402-agentkit`

Use a test upload first if you want a dry run: `python3 -m twine upload --repository testpypi dist/*`.

## Official MCP registry

The official MCP registry accepts packages that are already on npm. After `invar402-mcp` is published, follow the registry publish path documented at https://modelcontextprotocol.io (the `server.json` at the repo root is already filled in).
