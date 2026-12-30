FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node package.json package-lock.json server.js ./
COPY --chown=node:node worker ./worker
COPY --chown=node:node drizzle ./drizzle
COPY --chown=node:node scripts ./scripts
COPY --chown=node:node extension ./extension
COPY --chown=node:node mcp ./mcp
RUN npm ci --omit=optional --no-audit --no-fund
RUN mkdir -p /app/data && chown node:node /app/data
USER node
ENV PORT=3000 DATABASE_FILE=/app/data/jobpilot.sqlite NODE_ENV=production
EXPOSE 3000
VOLUME ["/app/data"]
CMD ["node","server.js"]
