ARG NODE_VERSION
FROM node:${NODE_VERSION}-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ARG NUXT_PUBLIC_APP_URL
ARG NUXT_PUBLIC_API_BASE_URL
ARG SOURCE_REVISION
RUN if [ -n "$SOURCE_REVISION" ]; then \
        printf '%s\n' "$SOURCE_REVISION" | grep -Eq '^[0-9a-f]{40}$' \
        && printf '{"revision":"%s"}\n' "$SOURCE_REVISION" > public/release.json; \
    fi \
    && test -n "$NUXT_PUBLIC_APP_URL" && test -n "$NUXT_PUBLIC_API_BASE_URL" && npm run build

FROM node:${NODE_VERSION}-bookworm-slim
WORKDIR /app
ARG NUXT_PUBLIC_APP_URL
ARG NUXT_PUBLIC_API_BASE_URL
ARG SOURCE_REVISION
LABEL org.opencontainers.image.revision="$SOURCE_REVISION"
ENV NUXT_PUBLIC_APP_URL=${NUXT_PUBLIC_APP_URL} NUXT_PUBLIC_API_BASE_URL=${NUXT_PUBLIC_API_BASE_URL}
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/.output ./.output
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
