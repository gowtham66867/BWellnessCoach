# Minimal, non-root Cloud Run container for BWellnessCoach (Track 01).
# Prepared for future review/deployment ONLY — not built or deployed.
FROM node:24-alpine

WORKDIR /app

# Copy only runtime files (never tests, eval, docs, .env, or local data)
COPY package.json server.mjs ./
COPY public ./public
COPY src ./src

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8080

# Run as built-in unprivileged user
USER node

EXPOSE 8080

CMD ["node", "server.mjs"]
