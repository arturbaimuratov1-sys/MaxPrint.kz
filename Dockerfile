FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package*.json ./
RUN npm ci
COPY app app
COPY lib lib
COPY bot bot
COPY start.mjs ./
COPY public public
COPY tsconfig.json next.config.mjs postcss.config.mjs ./
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 MAXPRINT_DIR=/data BOT_DATA_DIR=/data/bot PORT=8080
COPY --from=build /app /app
CMD ["node","start.mjs"]
