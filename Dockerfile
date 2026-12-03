FROM node:22-alpine
RUN apk add --no-cache git curl
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY public ./public
COPY assets ./assets
COPY config/repos.example.json ./config/repos.example.json
RUN mkdir -p /app/data
ENV HOST=0.0.0.0 PORT=8765 REPOSYNCER_CONFIG=/app/config/repos.json REPOSYNCER_DATA=/app/data
EXPOSE 8765
CMD ["node","src/server.js"]
