# Stage 1: Build React + Vite SPA
FROM node:22-alpine AS builder
WORKDIR /app

COPY frontend/package.json frontend/package-lock.json* ./
RUN npm install --no-audit --no-fund

COPY frontend/ ./

ARG VITE_MAPTILER_KEY=""
ENV VITE_MAPTILER_KEY=${VITE_MAPTILER_KEY}

RUN npm run build

# Stage 2: Serve static SPA + reverse proxy /api & /media with Nginx
FROM nginx:1.27-alpine
COPY infra/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
