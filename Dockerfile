# Stdio image for Glama introspection and local Docker installs.
# Starts with no secrets. Free tools call the public API; paid tools
# return an in-band 402 quote and never pay. No port is exposed.
FROM node:22-alpine
WORKDIR /app

COPY package.json ./
COPY bin ./bin
COPY src ./src
COPY server.json README.md LICENSE ./

# Zero npm dependencies; run as non-root.
USER node
ENTRYPOINT ["node", "bin/invar402-mcp.js"]
