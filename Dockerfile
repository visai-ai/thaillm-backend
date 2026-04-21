# Multi-stage Dockerfile for Bun + Hono project

# Stage 1: Dependencies
FROM oven/bun:1.2-alpine AS deps
WORKDIR /app

# Install Python 3 and pip
RUN apk update
RUN apk add --no-cache python3 py3-pip

# Copy package files
COPY package.json bun.lockb* ./

# Install production dependencies only
RUN bun install --frozen-lockfile --production

# Stage 2: Build (if needed for future build steps)
FROM oven/bun:1.2-alpine AS builder
WORKDIR /app

# Install Python 3 and pip
RUN apk update
RUN apk add --no-cache python3 py3-pip

# Copy package files
COPY package.json bun.lockb* ./

# Install all dependencies (including dev dependencies)
RUN bun install --frozen-lockfile

# Copy source code
COPY . .

# If you add a build step later, uncomment the following:
# RUN bun run build

# Stage 3: Runtime
FROM oven/bun:1.2-alpine AS runtime
WORKDIR /app

# Create non-root user for security
RUN addgroup -g 1001 -S nodejs
RUN adduser -S bunjs -u 1001

# Copy source files
COPY --from=builder --chown=bunjs:nodejs /app/src ./src
COPY --from=builder --chown=bunjs:nodejs /app/templates ./templates
COPY --from=builder --chown=bunjs:nodejs /app/drizzle ./drizzle
COPY --from=builder --chown=bunjs:nodejs /app/package.json ./
COPY --from=builder --chown=bunjs:nodejs /app/drizzle.config.ts ./
COPY --from=builder --chown=bunjs:nodejs /app/tsconfig.json ./

# Copy production dependencies from deps stage
COPY --from=deps --chown=bunjs:nodejs /app/node_modules ./node_modules

# Switch to non-root user
USER bunjs

# Expose the port your app runs on
EXPOSE 3001
ENV NODE_ENV=production

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:3001/ || exit 1

# Start the application
CMD ["bun", "run", "src/index.ts"]

