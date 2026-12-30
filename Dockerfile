FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node package.json server.js ./
COPY --chown=node:node worker ./worker
COPY --chown=node:node drizzle ./drizzle
RUN mkdir -p /app/data && chown node:node /app/data
USER node
ENV PORT=3000 DATABASE_FILE=/app/data/jobpilot.sqlite NODE_ENV=production
EXPOSE 3000
VOLUME ["/app/data"]
CMD ["node","server.js"]
