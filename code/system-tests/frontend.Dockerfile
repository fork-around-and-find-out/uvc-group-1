# Builds one frontend (a folder in code/frontend) for production and serves it as static files, the way it would be
# deployed. docker-compose.system-test.yml builds all six portals with it.
#
# The portals use SvelteKit's adapter-static: `npm run build` writes plain HTML/JS to build/, and every URL falls back to
# index.html. Vite bakes VITE_API_URL into that build, so it has to be the gateway's address as the browser reaches it.
# The ignore file next to this one (frontend.Dockerfile.dockerignore) keeps node_modules and old builds out of the image.

FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_API_URL
ENV VITE_API_URL=${VITE_API_URL}
RUN npm run build

FROM nginx:1.29-alpine
COPY --from=build /app/build /usr/share/nginx/html
# A file that exists is served as it is; any other path gets index.html, where the SvelteKit router takes over
COPY <<'EOF' /etc/nginx/conf.d/default.conf
server {
    listen 80;
    root /usr/share/nginx/html;
    location / {
        try_files $uri $uri/ /index.html;
    }
}
EOF
