# gethologram.ai/mcp (docs/AGENTS-MCP.md 8f): hologram-mcp, a headless Chromium holding one agent.html tab per agent.
# Build from the repository root: docker build -f deploy/mcp/Dockerfile -t hologram-mcp .
# Run with shared memory for Chromium (a proof aborts in the default 64 MB) and a volume for the agents' profiles:
#   docker run --shm-size=2g -p 8787:8787 -v hologram-agents:/data hologram-mcp
# About 0.9 GB of memory for the lobby and one agent; each further agent with an open tab adds a Chromium profile.
# The base is Playwright's own image at the version the shell's browser tests use, with its browsers installed.
FROM mcr.microsoft.com/playwright:v1.56.1-noble
WORKDIR /app
RUN npm init -y >/dev/null && npm install --no-audit --no-fund playwright@1.56.1
# Only what the server imports (deploy/mcp/files.txt), and the UOR MCP core it serves, pinned by its label.
COPY deploy/mcp/files.txt /tmp/files.txt
COPY hosts/web/ /tmp/shell/
RUN cd /tmp/shell && mkdir -p /app/shell && xargs -a /tmp/files.txt cp --parents -t /app/shell && rm -rf /tmp/shell /tmp/files.txt
RUN mkdir -p /data && chown pwuser:pwuser /data
USER pwuser
ENV HOLOGRAM_DATA=/data HOLOGRAM_SITE=https://gethologram.ai HOLOGRAM_BASE=https://gethologram.ai/mcp PORT=8787
VOLUME /data
EXPOSE 8787
CMD ["node", "/app/shell/mcp-bridge/hologram-mcp.mjs"]
