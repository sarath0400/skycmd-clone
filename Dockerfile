# syntax=docker/dockerfile:1

ARG NODE_VERSION=22
ARG PYTHON_VERSION=3.11

# ============================================================================
# STAGE 1 — BUILDER: install everything, build the frontend
# This stage is thrown away. Only what we copy out of it survives.
# ============================================================================
FROM node:${NODE_VERSION}-slim AS builder

WORKDIR /app

# Copy ONLY the package files first, not the whole app.
# Docker caches each step. Source code changes every commit; dependencies
# rarely do. Copying package.json alone means the slow `npm ci` below is
# re-used from cache unless the dependency list actually changed.
COPY package.json package-lock.json ./

# `npm ci` = clean install, exactly what package-lock.json pins.
# Not `npm install` — that can silently upgrade versions. A build must be
# reproducible: same input, same output, every time.
RUN npm ci

# NOW copy the source code.
COPY . .

# Build the React frontend into /app/dist
RUN npm run build

# Strip out devDependencies (vite, react, test tooling). The running app
# doesn't need them — they were only needed to BUILD.
RUN npm prune --omit=dev

# ============================================================================
# STAGE 2 — RUNTIME: the image we actually ship
# Starts fresh from a clean base. None of the build tools come along.
# ============================================================================
FROM node:${NODE_VERSION}-slim AS production

WORKDIR /app

# Install Python + curl.
#   python3  -> our forecast script (Node spawns it)
#   curl     -> used by the HEALTHCHECK below
# `--no-install-recommends` and the `rm -rf` keep the image small: every MB
# here is an MB pulled on every single deploy.
RUN apt-get update && apt-get install -y --no-install-recommends \
      python3 \
      python3-pip \
      curl \
    && rm -rf /var/lib/apt/lists/*

# Install the Python maths libraries.
# --break-system-packages: Debian protects its system Python; in a container
# there is nothing to protect, so we tell pip to go ahead.
COPY requirements.txt ./
RUN pip3 install --no-cache-dir --break-system-packages -r requirements.txt

# Copy ONLY the finished artefacts out of the builder stage.
# This is the payoff of multi-stage: the compiler, the dev packages, the
# source tree, the npm cache — all left behind in Stage 1.
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist         ./dist
COPY --from=builder /app/package.json ./package.json
COPY server/ ./server/

# Run as a NON-ROOT user.
# If someone breaks into the container, they land as `appuser` (uid 1001),
# not as root. Default Docker behaviour is root — that is a real risk and
# this is the single cheapest security win in the whole file.
RUN useradd --create-home --uid 1001 appuser \
    && chown -R appuser:appuser /app
USER appuser

# Documentation + the port App Service will map traffic to.
ENV NODE_ENV=production
ENV PORT=5000
EXPOSE 5000

# Docker/App Service polls this. If it fails repeatedly, the platform knows
# the container is sick and can restart it. This is why /api/health exists.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD curl -f http://localhost:5000/api/health || exit 1

# The one process this container runs. When it exits, the container dies.
CMD ["node", "server/index.js"]
