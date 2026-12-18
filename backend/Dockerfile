# Al-Amin backend (Node.js / Express API) – container image for Amazon ECR / ECS.
# Every line is explained in cloud/docker/DOCKER_EXPLAINED.md.

# Base image: official Node.js 22 (current LTS) on Debian 12 "bookworm", "slim" variant.
# It is an ARG only so the image can be tested with another Node 22 base; normally leave it as is.
ARG NODE_IMAGE=node:22-bookworm-slim

# ---------- stage 1: install the production dependencies ----------
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
# Only the package files first: this layer is reused from cache until the dependencies change.
COPY package.json package-lock.json ./
# Exact versions from package-lock.json, without jest / supertest / mongodb-memory-server.
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

# ---------- stage 2: the image that actually runs ----------
FROM ${NODE_IMAGE}
ENV NODE_ENV=production \
    PORT=5000
WORKDIR /app
# node_modules from stage 1 (no npm cache, no dev tools), then only the code the server needs.
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json ./
COPY --chown=node:node src ./src
COPY --chown=node:node openapi ./openapi
# Do not run as root inside the container: the official image already has a "node" user (uid 1000).
USER node
# The port the Express server listens on (documentation; ECS uses the task definition's portMappings).
EXPOSE 5000
# Local health check (docker run). ECS uses the health check in the task definition and the ALB its own.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||5000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
# Exec form: node is the main process and receives the stop signal from Docker / ECS directly.
CMD ["node", "src/server.js"]
