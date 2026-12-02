# syntax=docker/dockerfile:1

# ---------- 依赖安装与构建 ----------
FROM node:24-alpine AS build
WORKDIR /app
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    CI=true

# 先复制包管理配置以复用依赖层；锁文件被 .gitignore 忽略，全新克隆可能不存在，因此不做冻结安装
COPY .npmrc package.json pnpm-workspace.yaml ./
RUN npm install -g pnpm@10
RUN pnpm install --no-frozen-lockfile

COPY . .
# 前端静态资源 → .web/，服务端单文件产物 → .server/
RUN pnpm build:web && pnpm build:server

# ---------- 服务端运行镜像 ----------
FROM node:24-alpine AS server
WORKDIR /app
ENV NODE_ENV=production

# .server 已包含产物代码、追踪出的运行时依赖、.env.deploy、mail 与 @bull-board/ui
COPY --from=build /app/.server ./

# 密钥不打进镜像，运行时挂载到 /app/secrets（配置默认读取运行目录下的 secrets/）
USER node
EXPOSE 3000
CMD ["node", "--env-file", ".env.deploy", "index.mjs"]

# ---------- 前端静态资源镜像 ----------
FROM nginx:stable-alpine AS web
COPY resource/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/.web /usr/share/nginx/html
EXPOSE 80
