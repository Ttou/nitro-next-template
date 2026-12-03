# Nitro Next Template

一套开箱即用的后台管理系统模板：**Vue 3 + NestJS + Nitro** 同仓开发，前后端共享类型与校验规则，构建产物为独立的前端静态资源 + 单文件 Node 服务。

模板内置了仪表盘首页（统计概览 / 最近登录）、完整的 RBAC 权限体系（用户 / 角色 / 岗位 / 部门 / 菜单 / 字典 / 参数配置 / 通知公告）、登录安全链路（可开关图形验证码 + RSA 加密密码 + 失败锁定 / IP 限频 + 令牌续期）、三种布局与偏好设置（暗色主题 / 多标签页 / 菜单搜索 / 锁屏 / 全屏）、系统监控（在线用户 / 登录与操作日志 / 缓存监控 / 服务监控）、文件上传与 Excel 导入导出，可直接作为中后台项目的起点。

---

## 技术栈

### 前端

| 领域 | 选型 |
| --- | --- |
| 框架 | Vue 3（`<script setup>` + Composition API）、Vue Router 5、Pinia 4（持久化插件） |
| UI | Element Plus、PlusProComponents（`plus-page` / `plus-form` / `plus-dialog` 驱动 CRUD） |
| 请求 | Alova 3 + `alova/fetch`，接口类型由 OpenAPI 自动生成 |
| 图标 | Iconify（`@iconify-json/ep`） |
| 工具 | VueUse、vue-advanced-cropper、es-toolkit、dayjs、ufo、zod |
| 构建 | Vite 8 + Rolldown、EJS 模板注入、View Transition、暗色主题 |

### 服务端

| 领域 | 选型 |
| --- | --- |
| 框架 | NestJS 12（Express 之上的 `@nestjs/platform-node`） |
| 运行时 / 构建 | Nitro 3 + Rolldown（服务端打包为 `index.mjs`） |
| ORM | MikroORM 7（`defineEntity` schema 风格）、MySQL 8 |
| 数据校验 | Zod 4 + `StandardSchemaValidationPipe`，`zod-openapi` 生成 OpenAPI |
| 鉴权 | `@xlt-token/*`（JWT HS256 多 kid 轮换、Redis 会话、注解式权限校验） |
| 缓存 / 队列 | Redis 7（ioredis）、BullMQ 6 + Bull Board |
| 文件存储 | `@nestjs/storage` S3 兼容磁盘（本地用 RustFS，可换 MinIO / OSS / S3） |
| 邮件 | `@nestjs/mail`（`FileTemplateEngine` 模板、SMTP / 日志传输、内置重试与幂等） |
| 日志 | pino + pino-http + pino-pretty，日志经 OTel `trace_id` / `span_id` 关联链路 |
| 其他 | nestjs-cls（请求上下文）、nestjs-pino、Terminus 健康检查、@nestjs/throttler、excelts、hash-wasm、@napi-rs/canvas |

### 工程化

pnpm + Node 24、TypeScript 6、ESLint（`@antfu/eslint-config`）、Stylelint、Alova Wormhole（接口代码生成）、Docker Compose（MySQL / Redis / RustFS / OpenObserve）。

---

## 整体架构

```mermaid
flowchart LR
  subgraph Browser["浏览器"]
    V["Vue 3 SPA<br/>Element Plus + plus-pro-components"]
  end

  subgraph Dev["开发期 (pnpm dev)"]
    VD["Vite Dev Server"] -->|"/api /health /bull-ui /openapi-json"| NE["NestJS App<br/>(nitro/vite 插件挂载)"]
  end

  subgraph Prod["生产期"]
    WEB[".web 静态产物"] --> GW["网关 / Nginx"]
    GW -->|"/api"| SRV[".server/index.mjs<br/>Nitro + NestJS"]
  end

  subgraph Infra["基础设施"]
    MYSQL[("MySQL 8")]
    REDIS[("Redis 7")]
    S3[("RustFS / S3")]
    OO[("OpenObserve")]
  end

  V --> VD
  V --> WEB
  NE --> MYSQL
  NE --> REDIS
  NE --> S3
  NE -->|"logs / traces / metrics"| OO
  SRV --> MYSQL
  SRV --> REDIS
  SRV --> S3
  SRV -->|"logs / traces / metrics"| OO
```

### 分层说明

- **`web/`** — 纯前端 SPA。路由由后端返回的菜单树动态生成，登录态与按钮权限存 Pinia。
- **`server/`** — NestJS 应用，按「控制器 → 服务 → ORM」组织，统一挂在 `/api` 前缀下。
- **`shared/`** — 前后端共享层：枚举（`enum-plus`）、Zod DTO、工具函数。前端默认只引 `enums` / `utils`；`dtos` 通过 `~db` 引用实体类型（`import type`，运行时被擦除），而 `~db` 别名只在 `tsconfig.node.json` 中声明，所以该目录的类型检查由 node 项目负责，`tsconfig.app.json` 里做了 exclude（注意 exclude 只过滤 include 匹配，不阻止显式 import；登录页就单独引了 `loginReqSchema`）。导入导出表不在这一层，见 `server/apis/**/*.excel.ts`。
- **`db/`** — MikroORM 实体（`defineEntity`）、版本化迁移（`migrations/`）与 Seeder，供服务端和 `scripts/*` 共用。
- **`nestjs-modules/`** — 自研可复用模块：`cache`、`captcha`、`excel`、`hash`、`alova`，通过 `registerAsync` 注入配置，全局注册。
- **`scripts/`** — 开发脚本：带环境的 dev 启动、密钥生成、数据库迁移、初始化与种子数据。

### 一次请求的完整链路

以「查询用户分页」为例：

1. 页面 `web/views/biz/system/user/index.vue` 调用 `Apis.SystemUser.findPage()`。
2. Alova 拦截器注入 `Authorization: Bearer <token>`，丢弃空查询参数。
3. 请求命中 `/api/system/user/findPage`，`XltTokenGuard` 校验 token 并把当前用户写入 CLS，再校验 `@XltCheckPermission` 声明的按钮权限。
4. `StandardSchemaValidationPipe` 用 Zod schema 校验入参，失败抛 `BadRequestException`（取第一条错误信息）。
5. Service 通过 MikroORM 查询，`ContextService` 提供当前用户与审计字段填充。
6. `DefaultFilter` 统一异常结构，前端 Alova `responded` 拦截器统一弹错；401 先尝试续期并重放，失败再清空登录态。

---

## 目录结构

```
.
├── web/                        # 前端 SPA
│   ├── apis/                   # Alova 生成代码 + 实例配置（勿手改生成文件）
│   ├── components/             # 全局组件（AppTabs / 面包屑 / 头部菜单 / 通知铃铛 / 富文本编辑器 /
│   │                           #   设置抽屉 / 验证码 / 改密 / 个人中心 / 头像裁剪 / IframeView）
│   ├── directives/             # v-permission 按钮级权限指令
│   ├── hooks/                  # useDict / usePageInstance / useIcons 等
│   ├── layouts/                # DefaultLayout（侧边栏 + 标签页 + 顶栏：全屏 / 菜单搜索 / 锁屏 / 偏好设置）
│   ├── router/                 # 静态路由 + 登录守卫 + 动态路由注入
│   ├── store/                  # Pinia（token / 用户 / 菜单 / 权限 / 偏好设置）
│   ├── utils/                  # 菜单转路由、RSA 加密、字典、表单、下载
│   └── views/
│       ├── biz/dashboard/      # 仪表盘（统计概览 / 最近登录）
│       ├── biz/profile/        # 个人中心（资料展示 / 编辑资料 / 修改密码）
│       ├── biz/inbox/          # 消息中心（全部 / 未读 / 已读、详情与全部已读）
│       ├── biz/system/         # 用户 / 角色 / 岗位 / 部门 / 菜单 / 字典 / 配置 / 通知公告 / 文件管理 / 邮件日志
│       ├── biz/monitor/        # 在线用户 / 登录日志 / 操作日志 / 缓存监控 / 服务监控
│       └── sys/                # 登录 / 注册 / 激活 / 重置密码 / 过期改密 / 错误页 / redirect
├── server/                     # NestJS 服务端
│   ├── apis/                   # 业务接口（Controller + Service + Module）
│   ├── configs/                # 配置聚合 + 各模块 options
│   ├── constants/              # 对象键规则（storage.constant）
│   ├── enums/                  # 错误码、缓存键、CLS 键、URL、运行环境
│   ├── customs/                # ORM 日志、健康检查指标、Redis/Token 定制
│   ├── filters/                # 全局异常过滤器
│   ├── guards/                 # XltTokenGuard（登录 + 权限 + 角色）
│   ├── interceptors/           # 登录日志拦截器
│   ├── middlewares/            # Basic Auth（保护 /health、/bull-ui）
│   ├── modules/                # 自定义模块，index.ts 统一导出
│   │   ├── context/            # 基于 CLS 的请求上下文服务
│   │   ├── import-task/        # 导入任务暂存（Redis，上传与进度消费解耦）
│   │   ├── mail/               # 邮件服务（MailService / 日志 / 邮件类）
│   │   ├── password/           # 密码策略（历史复用、有效期与过期判定）
│   │   ├── queues/             # BullMQ 队列注册与消费者（登录日志 / 操作日志 / 邮件发送 / 存储对账）
│   │   └── remote/             # 外部服务调用（IP 归属地解析）
│   ├── validators/             # 上传文件类型校验
│   ├── app.module.ts           # 根模块（全局模块 / 守卫 / 管道 / 过滤器）
│   └── main.ts                 # 启动入口、OpenAPI 文档生成、Basic Auth
├── shared/                     # 前后端共享：enums / dtos / utils
├── db/                         # entities / seeders
├── nestjs-modules/             # 自研 NestJS 模块（cache/captcha/excel/hash/alova）
├── scripts/                    # dev / gen-secrets / db-init / db-seed
├── resource/                   # 部署资源（.env.deploy、package.json、secrets/、mail/templates）
├── public/                     # 静态资源
├── docker-compose.yml          # 仅起基础设施：MySQL / Redis / RustFS / OpenObserve
├── nitro.config.ts             # 服务端构建与部署文件复制
├── vite.config.ts              # 前端构建与 dev 期 nitro 挂载
└── alova.config.ts             # OpenAPI → 前端接口代码生成
```

---

## 核心机制

### 1. 前后端一体开发，构建期分离

- **开发**：`pnpm dev` 启动 Vite，`nitro()` 插件把 NestJS 挂到同一端口；`nitro.config.ts` 的 `$development.routes` 将 `/api|/health|/bull-ui|/openapi-json/**` 交给 `server/main.ts`，其余走 Vite。因此开发期无跨域、无反向代理。
- **生产**：`build:web` 输出 `.web/`（`noPublicDir` 关闭，前端独立部署）；`build:server` 用 Nitro 打包出 `.server/index.mjs`，并把 `resource/.env.deploy`、`resource/package.json`、`resource/secrets/`、`resource/mail/`、`@bull-board/ui` 一并复制进产物目录，产物可脱离源码独立运行。

### 2. Zod 单一数据源：校验 → 文档 → 前端类型 → 表单规则

一份 schema 同时产出四样东西：

```
shared/dtos/*.ts (zod)
   ├─> 运行时校验：@Body({ schema: xxxSchema() }) + StandardSchemaValidationPipe
   ├─> OpenAPI 文档：zod-openapi 转换（input/output 双向，响应剥离 additionalProperties）
   ├─> 前端接口类型：alova wormhole 读取 /openapi-json 生成 web/apis/
   └─> 前端表单规则：zodFormRules(xxxReqSchema()) 生成 element-plus rules
```

`lazySchema()` 延迟构造避免循环依赖，`defineSchema` 负责注册组件名。实体对应的 schema 放在 `shared/dtos/for-db`，用 `satisfies EntityDtoSchema<Entity>` 保证字段与实体一致；接口出入参放在 `shared/dtos/for-api`。

前端表单不再手写 `rules`，统一用 `web/utils/zod.ts` 的 `zodFormRules()` 消费同一份请求 DTO：逐字段生成 blur/change 规则，空值按 `undefined` 校验（可选字段清空不误报、必填字段仍提示「不能为空」）；传入 `model` 可执行 DTO 上的跨字段 `refine`（如两次密码一致），`extra` 用于追加 DTO 之外的表单字段规则。

### 3. 登录与鉴权

```
GET  /api/auth/login-options → { captchaEnabled }，登录页据此决定是否渲染验证码
GET  /api/auth/public-key   → 返回 RSA 公钥（SPKI/Base64）
POST /api/auth/login        → { userName, password(密文), captchaId?, captchaValue? }
                              ↓ 锁定 / IP 限频检查 → 验证码校验（可关闭，Redis）→ RSA-OAEP-256 解密 → bcrypt 校验
                              ↓ StpLogic.login() 签发令牌（7d 固定过期，会话存 Redis）
POST /api/auth/refresh      → 携带当前令牌换取新令牌，旧令牌立即作废
后续请求                     → Authorization: Bearer <token>
                              ↓ XltTokenGuard 校验 + 写入 CLS + @XltCheckPermission 权限校验
```

- 密码在浏览器用 `crypto.subtle` 加密，明文不出网；RSA 密钥对由 `pnpm gen:secrets` 生成到 `resource/secrets/`。
- 生产环境缺少密钥文件会**直接启动失败**，避免多实例各自生成导致解密随机失败。
- 失败锁定：同账号连续 5 次密码错误锁定 10 分钟；同 IP 10 分钟内失败 20 次返回 429；验证码错误不计入失败次数。
- 验证码开关由参数 `sys.captcha.enabled` 控制（缺省开启），关闭后登录页自动隐藏验证码且登录接口不校验。
- 自助注册开关由参数 `sys.register.enabled` 控制（配置缺失时关闭，种子初始化为开启）；开启后新用户需邮箱激活，默认分配 `sys.role.user` 角色。
- 密码策略：新密码需 8–32 位，且至少包含大写字母、小写字母、数字、特殊字符中的三类；创建用户、重置密码、修改密码共用同一份 DTO 校验。
- 密码历史与有效期：`sys.password.historyCount` 控制最近 N 次密码不可复用（默认 5，0 不保留历史），`sys.password.expireDays` 控制有效期（默认 90 天，0 永不过期）；过期后登录会跳转强制改密页，服务端仅放行改密、身份、刷新与登出接口。
- 前端 Alova 拦截器收到 401 时先调用 `POST /api/auth/refresh` 续期并重放请求（并发单飞），刷新失败才清空登录态；新令牌通过 `storage` 事件同步到其他标签页。
- 权限标识统一维护在 `shared/enums/permission.ts`，服务端 `@XltCheckPermission(PermissionEnum.X)` 与前端 `v-permission="PermissionEnum.X"` 同源。
- 用户权限来自「角色 → 菜单」聚合：菜单类型为 `F`（按钮）的 `menuKey` 作为权限点，其余作为路由。

### 4. 请求上下文（CLS）

`nestjs-cls` 为每个请求建立独立上下文，`ContextService` 封装常用能力：

- `getCurrentUser()` / `setCurrentUser()`
- `bindCurrentUserToEntity(entity, 'create' | 'update')` 自动填充审计字段
- `createHttpContext()` 适配 xlt-token 的 `HttpContext`
- 不再生成请求 ID，日志与链路统一通过 OTel `trace_id` / `span_id` 关联

### 5. 异步任务与监控

- 登录成功/失败由 `LoginLogInterceptor` 投入 `login_log` 队列，不阻塞登录响应。
- `LoginLogProcessor` 消费任务：解析 IP 归属地（内网 IP 直接标记），写入 `sys_login_log`；失败重试 3 次、指数退避。
- `StorageOrphanProcessor` 定时对账存储与 `sys_storage_file`：删除「有对象无记录」的孤儿对象和「有记录无对象」的悬挂记录。需显式开启（`STORAGE_CLEANUP_ENABLED`），默认只统计不删除；只处理 `{visibility}/{biz}/` 前缀下、且早于保留期的数据。
- Bull Board 面板挂载在 `/bull-ui`，始终由 Basic Auth 保护：凭证来自 `BASIC_AUTH_USER` / `BASIC_AUTH_PASS`（开发默认 `admin / 123456`），生产未配置时拒绝所有访问。
- 健康检查 `/health` 覆盖 MySQL、S3 存储（服务可达 / 凭据 / 目标桶）、BullMQ 队列、堆内存、外部 IP 解析服务；本地磁盘水位不再纳入，避免与对象存储的实际容量混淆。
- 队列检查对注入的 `login_log` 队列执行一次只读 `getJobCounts`，调用成功即视为队列与 Redis 可用；不设积压 / 失败数阈值。
- 服务端日志、traces、metrics 统一写入自建 OpenObserve（本地 `http://localhost:5080`），浏览器遥测经 `/api/telemetry` 同源代理上报；访问日志不再包含请求 ID，按 `trace_id` 关联链路。

### 6. 文件存储

上传走 S3 兼容磁盘（本地 RustFS）：

- 目标桶（默认 `nitro-template`）需预先存在；`/health` 的 S3 检查以 `ListObjectsV2(max-keys=1)` 验证服务、凭据与桶，桶缺失或不可列举时报 down。
- 小文件走单文件直传：`direct/init` 返回预签名 PUT 地址，浏览器直接写入 S3，`direct/:id/complete` 校验大小与文件头后登记；命中秒传时直接返回已有文件。
- 秒传与去重：客户端按 4 MB 分块计算 SHA-256，服务端按「同用户 + 同哈希 + 同大小 + 同可见性 + 同业务类型」复用已有文件，不重复占用存储。
- 大文件走分片直传：`chunks/init` 在存储侧创建分片上传（MPU）并返回会话，`chunks/:id/part-url` 下发单个分片的预签名 PUT 地址，浏览器直接写入 S3，不再经过应用转发；初始化时会查询存储侧已上传分片，因此重复初始化即可断点续传，最大 1 GB。`chunks/:id/complete` 校验分片数量、大小与文件头后合并并登记，`DELETE chunks/:id` 中止 MPU 并清理会话。
- 分片直传要求存储服务允许浏览器跨域访问：开发环境的 RustFS 通过 `RUSTFS_CORS_ALLOWED_ORIGINS` 放行前端来源，生产需在对象存储侧配置 CORS。
- 图片上传可传 `compress=true`：JPEG / PNG / WebP / AVIF / HEIC 最长边压到 1920 并转 WebP，压缩后未变小或解码失败则保留原图；另提供 `POST images/:id/crop` 服务端裁剪接口，按矩形裁剪后输出 WebP 新文件；头像在浏览器端裁剪后再上传。
- 对象键为 `{visibility}/{biz}/{uuid}{ext}`，可见性决定是否匿名可读。
- 公开文件直接返回公开地址；私有文件校验归属后签发 300 秒临时地址。文件列表返回预览 / 缩略图地址，`files/:id/url?download=true` 强制以附件下载。
- 数据库写入失败会回收已落盘对象；进程崩溃等场景残留的孤儿由清理任务兜底（见「异步任务与监控」）。

### 7. 表格与导出

`nestjs-modules/excel` 基于 excelts + Zod：`defineExcel({ fileName, schema })` 即定义一张表的结构，导出按 schema 流式写出，导入按 schema 列顺序读取原始值交给业务校验。用户模块提供了完整的导入模板 / 导入 / 导出示例。导入接口先解析文件并返回 `{ taskId }`，实际导入按批执行并通过 SSE（`GET /api/system/import-task/stream?taskId=...`）推送进度，结束后下发 `{ success, fail, headers, items }`；失败行带 Excel 行号、原因与原始数据，前端可下载为 Excel 后修改重试。

---

## 功能清单

| 模块 | 能力 |
| --- | --- |
| 仪表盘 | 用户 / 角色 / 在线用户 / 今日登录、操作 / 文件数量概览，最近登录记录，统计卡片可跳转对应模块 |
| 登录鉴权 | 图形验证码（参数开关）、RSA 加密登录、失败锁定 / IP 限频、令牌续期、登出、公钥下发、密码复杂度策略 |
| 密码策略 | 最近 N 次密码不可复用、密码有效期与过期强制改密；过期后仅放行改密、身份、刷新与登出接口 |
| 自助注册 | 参数开关；账号 / 昵称 / 邮箱 / 密码注册，RSA 加密传输 + 密码强度校验；邮箱激活后才能登录，支持重发激活邮件；默认分配普通用户角色 |
| 布局与偏好 | 侧边栏 / 顶栏 / 混合三种布局切换、暗色主题、多标签页、面包屑层级导航、菜单搜索、全屏、锁屏，偏好持久化到本地 |
| 个人中心 | 独立 `/profile` 页面与资料/密码弹窗，支持查看资料、修改个人资料、修改密码、头像上传 |
| 用户管理 | 分页查询（含部门筛选、按数据权限过滤）、新增、编辑（同时维护角色 / 部门 / 岗位，邮箱唯一）、软删除、重置密码、启用/禁用快捷开关、导出、导入模板、批量导入（含角色 / 部门 / 岗位） |
| 角色管理 | 分页、增改、软删除（被用户引用时拒绝）、导出、导入、分配用户、分配菜单、数据范围配置（全部 / 自定义 / 本部门 / 本部门及以下 / 仅本人） |
| 岗位管理 | 分页、增改、软删除（被用户引用时拒绝）、导出、导入、分配用户 |
| 部门管理 | 树形列表、增改、软删除（含下级或被用户 / 角色引用时拒绝）、导入、导出 |
| 菜单管理 | 树形列表、增改、软删除（含下级或被角色引用时拒绝；目录 / 菜单 / 按钮，控制路由与权限） |
| 字典管理 | 字典类型与字典数据两级维护、按类型查询、级联软删除、导出、导入 |
| 参数配置 | 分页、增改、软删除（内置参数不可删）、按键查询、导出、导入 |
| 导入进度 | 各模块导入统一走异步任务：上传即返回任务 ID，SSE 分批推送已处理 / 总数与成功 / 失败数，完成后返回失败明细；任务仅本人可消费且只能消费一次 |
| 在线用户 | 在线会话分页、强制下线 |
| 登录日志 | 登录记录分页（IP、归属地、UA、耗时、状态），删除 / 清空 / 导出 |
| 操作日志 | 写操作异步落库（模块、业务类型、脱敏参数、IP 归属地、耗时、失败信息），分页筛选、详情、删除 / 清空 / 导出 |
| 缓存监控 | 键列表分页、按 key 查看详情、删除、清空 |
| 服务监控 | 服务器（主机 / 系统 / CPU / 负载 / 内存）、进程（内存 / 运行时长）、Redis（客户端 / 内存 / 命中率）、MySQL（连接 / 查询 / 缓冲池 / 数据量）实时指标，手动刷新 |
| 文件存储 | 小文件单文件直传与分片直传 / 断点续传（预签名地址直写 S3，最大 1 GB）、内容哈希秒传、图片压缩（JPEG / PNG / WebP / AVIF / HEIC）、服务端裁剪、头像裁剪、公开/私有访问、私有文件签名地址；业务分类（头像 / 图片 / 文档 / 附件） |
| 文件管理 | 已上传文件分页（文件名 / 业务类型 / 可见性 / 时间筛选）、图片缩略图、在线预览、强制下载、分片直传、删除（记录与存储对象一并清理） |
| 通知公告 | 富文本编辑、分页、新增、编辑、软删除、按标题 / 类型 / 状态 / 时间筛选，详情预览；头部铃铛展示未读数并支持单条 / 全部已读，消息中心按全部 / 未读 / 已读筛选，SSE 实时刷新 |
| 消息中心 | 面向所有用户的收件箱：公告分页、未读角标、点击自动已读、全部已读、详情预览 |
| 邮件服务 | 开发环境日志传输、生产 SMTP；`FileTemplateEngine` 文件模板；BullMQ 异步发送与重试；发送日志（收件人 / 模板 / 状态 / 尝试次数 / Message-ID / 失败原因）；管理端测试发送与模板预览 |
| 忘记密码 | 邮箱找回：统一提示防枚举、一次性临时令牌（15 分钟）、重置后踢出全部在线会话、接口限流 |
| 存储运维 | 孤儿文件清理（BullMQ 定时对账，默认 dryRun） |
| 系统运维 | 健康检查、队列面板（Basic Auth 保护）、全局接口限流（@nestjs/throttler + Redis 存储，默认每接口 120 次 / 60 秒，登录用户按 ID、未登录按 IP 计数） |

---

## 已知缺口与规划

以下是当前模板尚未实现、或实现不完整的能力。每条都标注了判定依据，便于二次开发时快速定位，不必再通读代码确认。

### 功能缺口

| 缺口 | 现状与依据 |
| --- | --- |
| 短信通道 | 已接入邮件通道（含忘记密码），短信验证码 / 通知尚未接入，验证码仅支持图形一种 |
| 定时任务管理 | 队列只服务内部场景（登录日志 / 操作日志 / 邮件发送 / 存储对账）。存储对账由 `storage-orphan.scheduler` 按环境变量固定调度，没有任务的增删改查、手动触发与执行记录 |
| 代码生成器 | 新增业务模块需手写 entity → DTO → API → 页面四层，无脚本化生成 |

### 架构与按需能力

- 多租户（数据隔离）、i18n、WebSocket 实时通信均未涉及；通知公告已通过 SSE 推送变更信号（多实例经 Redis Pub/Sub 广播），客户端收到后重新拉取列表。
- 文件能力：小文件单文件直传与分片直传均走预签名地址，应用只负责创建 / 合并 / 中止任务与登记；秒传按同用户内容哈希复用，跨用户不共享对象。AVIF / HEIC 压缩取决于运行时解码支持，失败时保留原文件；图片裁剪同时提供浏览器端（头像）与服务端接口。
- 未接入 Sentry 等第三方错误上报：服务端与前端错误统一写入自建 OpenObserve，暂无外部告警通道。

### 工程化缺口

| 缺口 | 现状与依据 |
| --- | --- |
| 自动化测试 | 全仓无 `*.spec.ts` / `*.test.ts`，也没有 vitest / jest 配置，因此暂无 `test` 脚本 |
| CI | 无 `.github`，提交后没有任何自动校验 |
| 提交守卫 | 提交信息遵循 emoji 规范，但没有 husky / lint-staged / commitlint 强制 |

### 建议补齐顺序

1. **测试 + CI**：`lint` / `typecheck` 已就绪，补上测试框架后接入流水线，建立完整回归防线。
2. **定时任务管理**：队列与调度器已具备，只需补 CRUD 与执行日志。

---

## 快速开始

### 环境要求

- Node.js **24**（见 `.node-version`）
- pnpm
- Docker（用于本地 MySQL / Redis / RustFS / OpenObserve）

### 启动步骤

```bash
# 1. 安装依赖
pnpm install

# 2. 启动基础设施（MySQL 3306 / Redis 6379 / RustFS 9000、9001 / OpenObserve 5080）
docker compose up -d

# 3. 生成登录加密与 JWT 密钥（写入 resource/secrets/）
pnpm gen:secrets

# 4. 建表 + 灌入种子数据
pnpm db:init
pnpm db:seed

# 5. 启动开发环境（前端 + API 同端口）
pnpm dev
```

默认账号：`admin / 123456`（初始密码来自 `db/seeders/sys-config.seeder.ts` 的 `sys.user.initPassword`）。

开发地址：

| 地址 | 说明 |
| --- | --- |
| `http://localhost:3000` | 前端页面 |
| `http://localhost:3000/api/*` | 业务接口 |
| `http://localhost:3000/openapi-json` | OpenAPI JSON（仅输出 JSON，不挂载 Swagger UI；接口生成源） |
| `http://localhost:3000/bull-ui` | 队列面板（Basic Auth，默认 `admin / 123456`） |
| `http://localhost:3000/health` | 健康检查 |
| `http://localhost:9001` | RustFS 控制台 |
| `http://localhost:5080` | OpenObserve 控制台（默认 `admin@example.com` / `Complexpass#123`） |

### 常用脚本

| 命令 | 作用 |
| --- | --- |
| `pnpm dev` | 以 `APP_ENV=dev` 启动 Vite + Nest |
| `pnpm lint` | ESLint 检查全仓 + Stylelint 检查 `web/` 样式 |
| `pnpm lint:fix` | ESLint 与 Stylelint 自动修复 |
| `pnpm typecheck` | 按项目引用执行 TypeScript 类型检查（前端 + 服务端） |
| `pnpm build:web` | 构建前端到 `.web/` |
| `pnpm build:server` | 构建服务端到 `.server/` |
| `pnpm gen:apis` | 从 OpenAPI 生成前端接口代码到 `web/apis/` |
| `pnpm gen:secrets` | 生成 RSA 密钥对与 JWT keys（已存在则跳过） |
| `pnpm db:init` | 删除数据库后按迁移文件重建全部表（会清数据） |
| `pnpm db:migrate` | 应用全部待执行迁移（目标库不存在时自动创建） |
| `pnpm db:migrate:create` | 按实体变更生成新的迁移文件到 `db/migrations/` |
| `pnpm db:migrate:status` | 查看已执行 / 待执行迁移 |
| `pnpm db:migrate:down` | 回滚最近一批迁移（初始迁移没有 down，不可回滚） |
| `pnpm db:seed` | 写入种子数据 |

> 开发服务默认监听 `3000`（`NITRO_PORT`），与 `alova.config.ts` 里的地址一致；改过端口时需同步修改该配置。

### 数据库迁移

结构变更以 `db/migrations/` 下的版本化迁移文件为准：`db:init` 与 `db:migrate` 都按迁移执行，不再直接对比实体建表。

```bash
# 1. 修改或新增实体后生成迁移，人工检查生成的 SQL
pnpm db:migrate:create

# 2. 应用到本地库
pnpm db:migrate

# 3. 查看状态 / 回滚最近一批
pnpm db:migrate:status
pnpm db:migrate:down
```

- 迁移文件与 schema 快照 `db/migrations/.snapshot-nitro_template.json` 需一并提交，`db:migrate:create` 依据快照计算增量。
- 执行目标默认 `127.0.0.1:3306/nitro_template`，可用 `DB_HOST` / `DB_PORT` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` 覆盖；部署时对生产库执行 `pnpm db:migrate` 即可。
- 初始迁移只有 `up`（生成器不为初始建表提供 `down`），所以 `db:migrate:down` 无法回滚到空库；需要重置时用 `pnpm db:init`。
- 引入迁移前就存在的旧库没有迁移记录，直接执行会因表已存在而失败：本地用 `pnpm db:init` 重建，线上需先按初始迁移手工建表或补齐 `mikro_orm_migrations` 记录。

---

## 构建与部署

```bash
pnpm build:web      # → .web/
pnpm build:server   # → .server/
```

`.server/` 内容：

```
.server/
├── index.mjs        # Nitro 打包后的服务入口
├── _chunks/ _libs/  # 拆分的代码与追踪到的依赖
├── node_modules/    # traceDeps 追踪出的运行时依赖
├── secrets/         # 由 resource/secrets/ 复制而来
├── .env.deploy      # 部署环境变量
└── package.json     # start: node --env-file .env.deploy index.mjs
```

启动方式：

```bash
cd .server && node --env-file .env.deploy index.mjs
```

部署要点：

1. `.web/` 是纯静态资源，交给 Nginx / CDN 托管；`.server/` 只提供 `/api`、`/health`、`/bull-ui`，需由网关把 `/api` 转发到 Node 服务（同域部署最省事，前端 Alova `baseURL` 为空）。
2. **密钥必须随产物分发**：`resource/secrets/` 会在构建时整体复制到 `.server/secrets/`，不要提交到公开仓库，也不要让多实例各自生成。
3. 生产配置来自 `resource/.env.deploy`（`APP_ENV=prod`、`NITRO_PORT` 等），`ConfigModule` 显式忽略 `.env` 文件，因此不要在 `.env` 里期待服务端配置生效。
4. 换存储只需改 `S3_*` 环境变量（endpoint / bucket / 凭证 / publicUrl），代码无需改动。

### 容器镜像

`Dockerfile` 提供两个运行目标，`docker-compose.yml` 中的应用服务挂在 `app` profile 下，不影响默认只起基础设施的用法：

| 目标 | 内容 | 说明 |
| --- | --- | --- |
| `server` | `.server/` 产物 + Node 24 | 提供 `/api`、`/health`、`/bull-ui`；密钥运行时挂载到 `/app/secrets`，不打进镜像 |
| `web` | `.web/` 产物 + Nginx | 托管静态资源，SPA 回退，并把 `/api`、`/health`、`/openapi-json`、`/bull-ui` 反代到 `server`（SSE 已关闭缓冲） |

```bash
# 1. 生成密钥（构建时跳过，运行时挂载进容器）
pnpm gen:secrets

# 2. 启动基础设施并初始化数据库
docker compose up -d mysql redis rustfs openobserve
pnpm db:migrate
pnpm db:seed

# 3. 构建并启动应用：前端 http://localhost:8080，接口 http://localhost:3000
docker compose --profile app up -d --build
```

- 首次使用前需在 RustFS 控制台（`http://localhost:9001`）创建 `nitro-template` 桶，并为直传配置 CORS。
- 预签名上传地址由 `S3_ENDPOINT` 生成，浏览器与容器都必须能访问；本地默认 `http://host.docker.internal:9000` 仅容器可达，需要直传时请把 `S3_ENDPOINT` / `S3_PUBLIC_URL` 都改成宿主机局域网地址（如 `http://192.168.1.10:9000`）。
- 数据库 / Redis / SMTP 通过 `DB_*`、`REDIS_*`、`MAIL_*` 环境变量注入；未配置 SMTP 时 Compose 默认 `MAIL_TRANSPORT=log`，生产请改为 `smtp` 并补齐凭证。
- `docker-compose.override.yml` 固定使用本机已有镜像且 `pull_policy: never`，在新机器上首次启动前请先删除该文件。

### 环境变量

| 变量 | 说明 |
| --- | --- |
| `APP_ENV` | `dev` / `prod`，决定配置分支与是否输出 OpenAPI 文档 |
| `NITRO_PORT` | 服务监听端口（默认 3000） |
| `NITRO_SHUTDOWN_DISABLED` | 部署环境关闭 Nitro 自带优雅退出钩子 |
| `BASIC_AUTH_USER` / `BASIC_AUTH_PASS` | `/health`、`/bull-ui` 的 Basic Auth 凭证；`/bull-ui` 未配置时拒绝所有访问 |
| `DB_HOST` / `DB_PORT` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` | 生产环境 MySQL 连接，缺省 `127.0.0.1:3306` / `root` / `nitro_template` |
| `REDIS_HOST` / `REDIS_PORT` / `REDIS_DB` / `REDIS_PASSWORD` | 生产环境 Redis 连接，缺省 `127.0.0.1:6379` / `0` / 无密码 |
| `APP_NAME` | 缓存、验证码、队列的键前缀，默认 `nitro_template` |
| `AUTH_RSA_PUBLIC_KEY` / `AUTH_RSA_PRIVATE_KEY` | 可选，PEM **文件路径**；不配则读 `resource/secrets/`（prod 为 `secrets/`） |
| `S3_ENDPOINT` / `S3_BUCKET` / `S3_REGION` | S3 兼容存储地址与桶 |
| `S3_ACCESS_KEY` / `S3_SECRET_KEY` | 存储凭证 |
| `S3_PUBLIC_URL` | 公开读地址（建议指向 CDN 或反向代理） |
| `RUSTFS_CORS_ALLOWED_ORIGINS` | 本地 RustFS 允许直传的前端来源（逗号分隔）；生产需在对象存储侧配置等价 CORS |
| `STORAGE_CLEANUP_ENABLED` | 是否注册孤儿文件清理定时任务，默认 `false` |
| `RATE_LIMIT_MAX` | 全局接口限流的单窗口请求上限，默认 `120` |
| `RATE_LIMIT_WINDOW_SECONDS` | 限流固定窗口时长（秒），默认 `60` |
| `STORAGE_CLEANUP_EVERY` | 执行间隔，`vercel/ms` 格式，默认 `1d` |
| `STORAGE_CLEANUP_RETENTION_DAYS` | 只处理早于该天数的孤儿，默认 `7` |
| `STORAGE_CLEANUP_DRY_RUN` | 默认 `true`（只统计不删除）；确认日志无误后设为 `false` |
| `TELEMETRY_ENABLED` | 是否上报遥测，默认 `true`；设为 `false` 时不创建 tracer / meter 与日志流 |
| `OPENOBSERVE_ENDPOINT` / `OPENOBSERVE_ORG` / `OPENOBSERVE_USER` / `OPENOBSERVE_PASSWORD` | OpenObserve 地址、组织与 Basic Auth 凭证，默认本机 `5080` / `default` / `admin@example.com`；容器内地址改为 `http://openobserve:5080` |
| `OTEL_SERVICE_NAME` / `OTEL_TRACES_SAMPLE_RATIO` | 服务名与根 span 采样比例（0~1，默认 `1`） |
| `VITE_APP_TITLE` | 前端页面标题（`.env`，构建期注入） |
| `VITE_TELEMETRY_ENABLED` | 前端是否上报遥测（`.env`，构建期注入），默认 `true`；数据经 `/api/telemetry` 同源代理写入 OpenObserve |
| `VITE_TELEMETRY_SAMPLE_RATIO` | 前端 trace 根采样比例 0~1，默认 `1` |

---

## 开发约定

### 新增一个接口

1. 在 `shared/dtos/for-api/` 定义请求/响应 schema（`lazySchema` + `defineSchema`），导出对应类型。
2. 在 `server/apis/<模块>/` 写 Controller / Service / Module，Controller 用 `@Body({ schema })`、`@Query({ schema })` 接入校验，用 `@XltCheckPermission(PermissionEnum.X)` 声明权限。
3. 在 `shared/enums/permission.ts` 增加权限点，并同步到菜单种子数据（按钮类型菜单）。
4. 需要导入导出时，在业务模块目录建 `<模块>.excel.ts`（如 `server/apis/system/user/user.excel.ts`），用 `defineExcel` 声明表格，由 Controller 直接相对引用；这类表格定义不进 `shared/dtos`，避免 API 契约混入表格实现。
5. 模块注册到 `server/apis/apis.module.ts` 的 `imports` 与 `RouterModule` 路由树（`/api` 前缀在此统一挂载）。
6. 启动服务后执行 `pnpm gen:apis`，前端即可获得 `Apis.Xxx.yyy()` 的类型提示。

### 新增一个页面

1. 在 `web/views/biz/<模块>/index.vue` 建页面（`import.meta.glob` 按 `views/biz/<component>/index.vue` 约定自动加载）。
2. 按现有模式拆分 `hooks/`：`useCreate`、`useUpdate`、`useRemove`、`useExport`、`useImport`，页面只负责列定义与编排。
3. 在「菜单管理」新增菜单记录，`component` 填相对 `views/biz/` 的路径，`menuKey` 决定权限标识；按钮权限用 `v-permission` 控制显隐。
4. 路由无需手写：登录后 `useUserStore.getInfo()` 拉取菜单树，`web/utils/menu.ts` 转成路由并 `addRoute`。

### 其他约定

- 数据库主键统一 UUID v7（`BaseEntity.id`），审计字段 `createBy/createdAt/updateBy/updatedAt` 由实体钩子与 `ContextService` 填充。
- 单次 `flush()` 由 MikroORM 隐式事务保证原子性；跨多次写入或混用 `nativeDelete` 的场景使用 `@nestjs-cls/transactional`：注入 `TransactionHost<TransactionalAdapterMikroOrm>`，用 `txHost.withTransaction()` 开启事务、在回调内通过 `txHost.tx` 取事务内 EntityManager。适配器位于 `server/customs/transactional-adapter-mikro-orm.ts`，在 `configs/options/cls.option.ts` 注册。
- 业务唯一键（账号、邮箱、角色/岗位/部门/配置/菜单标识、字典类型、同类型下的字典值）同时依赖预检与数据库唯一索引：预检负责给出友好提示，并发写入由唯一索引兜底，`DefaultFilter` 会把唯一冲突转换成 400 业务错误。新增唯一键时需在实体声明 `unique()` / `uniques` 并生成迁移。
- 软删除统一使用 `isDelete` 枚举字段（用户 / 角色 / 岗位 / 部门 / 菜单 / 字典 / 参数），查询需显式带上条件；删除前会校验引用关系（用户、角色、下级节点）。
- 外链菜单：菜单类型选「菜单」、是否外链选「是」，「跳转地址」填完整 `http(s)://` 地址（组件路径留空），点击侧边栏菜单时在新标签页打开；直接访问对应路由时回落为 iframe 渲染。缺少有效地址时控制台告警。
- 存储业务分类维护在 `shared/enums/storage.ts`，新增分类后需修改实体并执行 `pnpm db:migrate:create` 生成迁移，再 `pnpm db:migrate` 更新 `sys_storage_file.biz` 的 enum 列。
- 枚举统一用 `enum-plus` 定义，同时导出 `XxxEnum`、`XxxEnumValues`、`XxxEnumMap`。
- 配置按环境用 `ts-pattern` 的 `match(APP_ENV)` 分支声明，避免散落的 `process.env` 判断。
- 生成文件（`web/apis/createApis.ts`、`apiDefinitions.ts`、`globals.d.ts`）不要手改，改 schema 后重新生成。
- `web/**` 禁止 import `~db`、`~server`、`~nestjs-modules` 及服务端运行时库（`@mikro-orm/*`、`@nestjs/*`、`bullmq` 等）：dev 下 nitro 插件会注入这些别名，代码能解析，但 `build:web` 只有 `~web` / `~shared`，打包必失败。该边界由 ESLint 的 `ts/no-restricted-imports` 强制。
- 提交前跑 `pnpm lint` 与 `pnpm typecheck`。
