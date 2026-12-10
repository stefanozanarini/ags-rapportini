FROM node:22-bookworm-slim AS base
ENV TZ=Europe/Rome
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM base AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 TZ=Europe/Rome
RUN useradd -r -u 1001 app
COPY --from=build --chown=app /app ./
USER app
EXPOSE 3000
CMD ["sh", "-c", "npx prisma migrate deploy && npm start"]
