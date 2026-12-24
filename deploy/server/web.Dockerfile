# Builds the Operations and Admin dashboards and serves them with Caddy, which gets the HTTPS certificate by itself.
FROM node:22-alpine AS build
WORKDIR /src/apps/dashboard
COPY apps/dashboard/package.json apps/dashboard/package-lock.json ./
RUN npm ci
COPY shared /src/shared
COPY apps/dashboard ./
RUN VITE_AF_API_BASE_URL=/ npm run build

FROM caddy:2-alpine
COPY deploy/server/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /src/apps/dashboard/dist /srv
