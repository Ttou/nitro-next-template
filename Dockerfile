# syntax=docker/dockerfile:1

# ---------- 依赖安装与构建 ----------
FROM node:24-alpine AS build
WORKDIR /app
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    CI=true

# 先复制包管理配置以复用依赖层；锁文件入库，冻结安装保证两次构建解析到同一套依赖
COPY .npmrc package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN npm install -g pnpm@12.23.0
RUN pnpm install --frozen-lockfile

COPY . .
# 前端静态资源 → .web/，服务端单文件产物 → .server/
RUN pnpm build:web && pnpm build:server

# ---------- 数据库迁移镜像 ----------
# 复用构建阶段的依赖与 db/migrations，只跑一次 drizzle-kit migrate；server 镜像不含迁移工具
FROM build AS migrate
CMD ["pnpm", "db:migrate"]

# ---------- 服务端运行镜像 ----------
FROM node:24-alpine AS server
WORKDIR /app
# 时区只影响日志与邮件里的本地时间展示；数据库读写与筛选解析已由 DB_TIMEZONE 显式固定
ENV NODE_ENV=production \
    TZ=Asia/Shanghai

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
