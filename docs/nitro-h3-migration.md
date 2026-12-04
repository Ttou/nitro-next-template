# NestJS → Nitro h3 迁移方案（v5）

- 状态：已实施完成（P0–P5；依赖树无 Nest 包，遗留入口已删除）
- 分支：`nitro-h3`（基于 `next` 创建）
- 日期：2026-12-04

## 0. 目标与约束

1. 用 Nitro 3 自带的 h3 替换 NestJS，**最终依赖树中不保留任何 NestJS 相关包**（含 `@nestjs/*`、`nestjs-*`、`@nestjs-cls/*`、`@nestjs-modules/*`、`@bull-board/*`、`@xlt-token/nestjs`）。
2. 接口契约（路径、方法、参数、响应字段、错误体、状态码）与现有实现保持一致，`pnpm gen:apis` 的 key 集合零 diff。
3. OpenAPI 文档改用 `nitro-openapi-schemas` 生成；遥测不使用 `nitro-opentelemetry`（其对 Nitro 3 不可用），改为自研插件。
4. 迁移期间采用**绞杀者模式**：h3 文件路由与遗留 Nest 双栈共存，逐模块切换，可随时回滚。
5. 不再提供接口限流与 Bull Board 队列面板（本分支已移除，见 §1）。

### 0.1 `nitro-opentelemetry` 不可用的原因（0.10.3 实测）

- 顶层 `import { resolveNitroPath } from "nitropack/kit"`，该包不存在；
- 运行时插件依赖 Nitro 2 的 `beforeResponse` / `afterResponse` 钩子与 `nitro.h3App.resolve`；
- 类型增强挂载在 `'nitropack'` 模块上。

结论：自研 `server/middleware/telemetry.ts`（见 §4.6），能力对齐甚至优于原库。

## 1. 本分支已完成的前置动作

- 移除接口限流：`@nestjs/throttler`、`AppThrottlerGuard`、`RedisThrottlerStorage`、`rate-limit` 配置与 4 个 controller 上的 `@Throttle` / `@SkipThrottle`。
- 移除 Bull Board：`@bull-board/*` 依赖、`/bull-ui` 挂载、Basic Auth 中间件与相关配置、nginx/docker-compose/env/README 引用；BullMQ 队列本身保留。
- `/bull-ui` 现在 404；队列可观测性改为 OpenObserve 日志 + 业务落库，不再提供 UI。

## 2. 依赖替换总表

| 现依赖 | 替换 | 说明 |
| --- | --- | --- |
| `@nestjs/common` `@nestjs/core` `@nestjs/platform-node` | h3 + Nitro 文件路由 | 主体工作；express 随 platform-node 一并消失 |
| `@nestjs/config` | `c12` 读取根目录 `.config.{dev,prod}.yaml` + zod schema | 见 §4.12；Nitro 3 仅把 c12 作为 devDependency 内联，需显式加为直接依赖（`4.0.0-rc.4`，与 Nitro 内置版本对齐），YAML 解析由 c12 自带的 `confbox` 完成 |
| `@nestjs/swagger` + `zod-openapi` | `nitro-openapi-schemas` | OpenAPI 3.1.0 输出 |
| `@nestjs/throttler` | **无（已移除）** | 网关层兜底见 §7 |
| `@nestjs/bullmq` | `bullmq` 原生 `Queue` / `Worker` | 队列名与重试策略复用 `queues.constant.ts` |
| `@nestjs/drizzle` | drizzle 直连 | `db` 单例 + ALS 事务代理 |
| `@nestjs-cls` + `@nestjs-cls/transactional*` + `nestjs-cls` | `node:async_hooks` ALS | `ContextService` 读 ALS |
| `nestjs-pino` | `pino` + response hook | 保留 `trace_id` / `span_id` |
| `@nestjs-modules/ioredis` | ioredis 单例 | |
| `@bull-board/*` | **无（已移除）** | |
| `@xlt-token/nestjs` | `@xlt-token/core` | header-only token，逻辑不变 |
| `@nestjs/storage` | `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` | 见 §4.10 |
| `@nestjs/mail` | `nodemailer` + `handlebars` | 见 §4.9 |
| `rxjs`（仅 SSE 用） | `createEventStream` + async iterable | |
| `reflect-metadata`、`tslib`、Oxc legacy decorators、`traceDeps` | 删除 | P5 用 `pnpm why` 校验后移除 |

新增依赖共 5 个：`nodemailer`、`handlebars`、`@aws-sdk/client-s3`、`@aws-sdk/s3-request-presigner`、`c12`。

## 3. 目标目录结构

```
.config.dev.yaml          # 开发配置（入库，仅非敏感默认值）
.config.prod.yaml         # 生产配置（入库，仅非敏感默认值；构建时复制进产物）
server/
  middleware/               # Nitro 扫描为全局中间件（H3Core 无 use()/on()，不要写 plugins + h3.use）
    telemetry.ts            # OTel：全局中间件建立 server span（§4.6）
    request-context.ts      # ALS 请求上下文，后续代码可直接取值
  routes/
    api/**                  # 文件路由，一个文件一个方法
  error.ts                  # nitro.config errorHandler：统一 { status, message } 响应
  runtime/
    context.ts              # ALS 请求上下文 + 当前用户快照读写
    guards.ts               # requireLogin() / permission(code) 等 h3 middleware 工厂
  configs/
    config.schema.ts        # zod 4 schema：配置形状 + 默认值 + 启动期校验
  compat/
    db.ts                   # Drizzle 单例
    logger.ts               # pino 单例
    config.ts               # c12 加载 YAML + 环境变量覆盖（§4.12）
  lib/
    s3/{client,presign,multipart,upload}.ts
    mail/{mailable,renderer,transport,mailer}.ts
  telemetry/                # 保留：telemetry.ts / 配置 / 日志流
```

## 4. 关键契约

### 4.1 路由与文档（只用框架原语）

- 文件路由直接导出 h3 的 `defineValidatedHandler`（有校验）或 `defineHandler`（无校验），**不新增 `defineApiRoute` 之类的自定义路由工厂**：

  ```ts
  export default defineValidatedHandler({
    validate: { query: listQuerySchema, body: createBodySchema },
    middleware: [
      permission('system:user:list')
    ],
    meta: {
      openAPI: {
        operationId: 'UserController_list',
        tags: ['User'],
        responses: {
          200: { description: 'OK' }
        }
      }
    },
    handler: async (event) => { /* getValidatedQuery / event.req.json() */ },
  })
  ```

- 机制：h3 `defineHandler` 用 `Object.assign` 把 `validate`、`meta` 挂到返回函数上，并把 `middleware` 组合进函数本身；`nitro-openapi-schemas@3.0.2` 绕过 Nitro 的懒加载包装、直接 import 每个 handler 读取这两个字段（README 明确此机制），因此不需要任何预生成元数据。
- 不使用 Nitro `defineRouteMeta` 承载 OpenAPI：它在构建期用 Oxc 做静态字面量提取（仅对象/数组/字面量，zod 引用会被丢弃），运行时是 no-op，只服务于 Nitro 内置的 `/_openapi.json`。
- `operationId` 手动设置为 `${Controller}Controller_${action}`，tag 为 controller 去掉 `Controller`，保证 alova 生成 key 与现状一致（124 端点 / 24 tag）。
- 路径参数不在 h3 `validate` 范围内（仅 body/headers/query），文档由路由 pattern 推导为 string；运行时用 `getValidatedRouterParams` 校验。
- 一个方法一个文件；SSE、遥测上报、上传等无法被文档插件正确表达的接口，仍是 `server/routes/api/**` 下的文件路由，只是不写 `meta.openAPI`，从而不出现在文档里。Nitro 运行时实例是 `H3Core`（无 `use()` / `on()`），不能像完整 `H3` 那样在插件里即时注册路由。
- 注意：`defineValidatedHandler` 在 h3 2.0.8 标注 experimental；锁定 h3 版本（随 Nitro 升级同步），由 golden 契约测试兜底（见 §7）。

### 4.2 校验

- body：`validate.body` 由 h3 校验，handler 内 `await event.req.json()` 返回校验后的值并收窄类型；非法 JSON 抛 400。
- query：同一 schema 既放 `validate.query`（文档据此展开为 parameters），又在 handler 内 `getValidatedQuery(event, schema)` 取强类型结果；重复参数为数组，数字/布尔用 `z.coerce`（h3 校验后回写 URL 的是字符串，`getValidatedQuery` 再按 schema 转换一次，二者共用同一 schema）。
- params：`getValidatedRouterParams(event, schema)`；只做运行时校验，不进文档（文档由 pattern 生成）。
- 统一 400：h3 把校验失败转为 `HTTPError(400, { data: { issues } })`，在 §4.3 的 `onError` 中映射为现有 `{ status, message }`，message 取 `issues[0].message`，与现 `StandardSchemaValidationPipe` 一致。

### 4.3 错误契约

- 全局 `onError` 单点映射，覆盖 `DefaultFilter` 的三条规则：
  1. 唯一键冲突 → 400；
  2. `HttpException` 对象响应原样透传；
  3. 其余 → `{ status, message }`；
- 4xx 记 warn、5xx 记 error，与现日志级别一致；
- 路由层抛 h3 的 `new HTTPError({ status, message })`，不手写响应体；
- 注意：h3 在进入自定义 `onError` 前会对「非 HTTPError」的异常执行 `console.error`（整块堆栈）。鉴权守卫需把 xlt 的 `NotLoginException` / `NotPermissionException` 转成 `HTTPError` 再抛，避免 4xx 也刷堆栈、并把 token 打进日志。

### 4.4 请求上下文与事务

- `requestContext` 中间件用 `AsyncLocalStorage` 保存当前用户、请求事件；
- Drizzle 事务：`db.transaction(cb)` 把 tx client 写入 ALS，`db` 代理在事务内自动切换，替代 `TransactionHost`；
- 双栈期间 h3 与 Nest **必须共用同一个 Drizzle 实例**（`compat/db.ts`），避免连接池翻倍。

### 4.5 鉴权管道（无限流）

顺序：token → passwordExpired（`requireLogin()` 内）→ permission（路由级 h3 middleware）→ 校验（handler 自带）→ oper/login log。

`requireLogin()` 已提为全局中间件（`server/middleware/30-auth.ts`）：`/api` 路由默认要求登录，登录、注册、验证码、遥测上报等公开接口在 `PUBLIC_PATHS` / `PUBLIC_PREFIXES` 中显式放行；业务路由只声明 `permission`。

- token：`@xlt-token/core` 的 `checkLogin`（header-only Bearer），成功后在 ALS 写入当前用户（含角色、权限 `menu.menuKey`、部门、数据范围）；
- passwordExpired：`requireLogin()` 内校验，沿用现有 allowlist（logout / refresh / current-user info / profile / update-password），403 `PASSWORD_EXPIRED_ERROR`；
- permission：不依赖 route 元数据（Nitro 文件路由的 `defineRouteMeta` 在运行时不生效），改为在 handler 定义里用 h3 原生 `middleware` 声明：`middleware: [permission('system:user:list')]`。`permission(code)` 是十余行的 h3 middleware 工厂（从 ALS 取用户、比对权限码/角色，失败抛 403），不是路由定义包装器；无权限要求的公开接口不写该项；
- 日志：操作日志为全局后置中间件（`try { return await next() } finally {}` 记录状态与耗时），对 `/password|token|secret|credential/i` 掩码、截断 2000；登录日志读取 `userName` 与 UA，入队不阻塞响应；
- 队列：`login_log`、`mail`、`oper_log`、`scheduled_job` 使用 bullmq 原生 Worker，注册队列实例供 h3 侧投递。

### 4.6 遥测（自研中间件）

新增 `server/middleware/telemetry.ts`，复用现有 `server/telemetry/telemetry.ts` 的 TracerProvider/MeterProvider。

Nitro 3 的运行时是 `H3Core` 基类（没有 `use()`/`on()`），全局中间件只能放 `server/middleware/*.ts`：Nitro 会扫描该目录，把默认导出挂到 `h3App["~middleware"]`。中间件签名为 `(event, next)`，返回 `undefined`/`next()` 继续，返回 Response 短路。

```ts
// server/middleware/telemetry.ts
export default async function telemetry(event: H3Event, next: () => unknown) {
  if (EXCLUDED.some(p => event.url.pathname.startsWith(p)))
    return next()
  const parent = propagator.extract(context.active(), event.req.headers, getter)
  const span = tracer.startSpan(`${method} ${route}`, { kind: SERVER, attributes }, parent)
  try {
    return await context.with(trace.setSpan(parent, span), next)
  }
  catch (err) {
    span.recordException(err)
    span.setStatus({ code: ERROR })
    throw err
  }
  finally {
    // 状态码取 event.res.status，错误分支取 error.status/statusCode ?? 500
    // span.end() + http.server.requests / http.server.request.duration（属性同现有拦截器）
  }
}
```

- `context.with` 保证 mysql2 / ioredis / undici 等子 span 正确挂到请求 span 下；
- 路由名取 `event.context.matchedRoute?.route`（h3 在 dispatch 前写入，中间件可见），404 落 `unknown`；
- W3C `traceparent` 提取保持与现有 `HttpTelemetryInterceptor` 一致；排除 `/openapi`、`/api/telemetry`（已无 `/bull-ui`）；
- dev 可选开启 `tracingChannel` + `tracingLogger` 打印本地时间线，仅调试用，不进生产。

### 4.7 OpenAPI 单一来源

- P5 后 dev 的 `/openapi-json` 只读取 `nitro-openapi-schemas` 生成的 `/_openapi.json`，过滤无 `operationId` 的文件路由后按路径字典序输出；
- 全程保持 `pnpm gen:apis` 零 diff 作为回归 gate；
- 输出为 OpenAPI 3.1.0，已在 P0 验证 alova codegen 兼容。

### 4.8 遗留兜底（已在 P5 拆除）

- 绞杀期通过 dev `routes` 通配与 prod `serverEntry` 把未迁移路径转给 Nest；P5 已删除 `server/entry.ts`、`serverEntry` 与通配路由；
- 现在全部接口由 `server/routes/api/**` 文件路由处理，`/openapi-legacy-json` 不再存在；
- 依赖树已无 `@nestjs/*`、`nestjs-*`、`@nestjs-cls/*`、`@nestjs-modules/*`、`@xlt-token/nestjs`。

### 4.9 邮件（nodemailer + handlebars）

- `Mailable<T>` 本地接口，`render(data, { locale, to })` 返回 `{ subject, template, context }`；邮件类去掉 `@Injectable`；
- 渲染：handlebars 兼容现有 `{{ }}` / `{{{ body }}}` 语法；layout 用 `SafeString` 注入 body；`.txt` 同源；locale 候选顺序 `name.<locale>.html → name.html`；dev 按 mtime 失效编译缓存，prod 永久缓存；
- 发送：`nodemailer.createTransport`（`log` → `streamTransport` 写 pino；`smtp` → 单例连接池）；`messageId` 用邮件日志 id，头带 `X-Idempotency-Key`；
- 错误：`MailSendError { permanent }`，`EAUTH` / `EENVELOPE` / SMTP `responseCode >= 500` 标永久，Worker 抛 `UnrecoverableError`；4xx 交给 BullMQ 退避重试；
- `MailService.enqueue/sendTest/preview` 流程不变，只替换 Mailer 与类型；
- 验收：改造前用现 Mailer 渲染 4 个模板的 subject/html/text 快照，改造后 diff 为 0。

### 4.10 存储（@aws-sdk/client-s3）

API 映射：

| 现 `S3Disk` API | 替换 |
| --- | --- |
| `new S3Disk(opts)` | `new S3Client({ endpoint, region, forcePathStyle: true, credentials })` |
| `url(key)` | `${S3_PUBLIC_URL}/${encodeKey(key)}` |
| `signedUrl(key, { expiresIn, disposition, filename })` | `getSignedUrl(GetObjectCommand({ ResponseContentDisposition }), { expiresIn: 300 })` |
| `getBuffer` / `get(range)` | `GetObjectCommand` → `transformToByteArray()` / `Range` |
| `put` | `PutObjectCommand` |
| `delete` | `DeleteObjectsCommand`（1000/批） |
| `stat` | `HeadObjectCommand`（`NoSuchKey` → 现有 404 分支） |
| `listAll` | `ListObjectsV2Command` + `ContinuationToken` |
| 手写 SigV4 分片客户端（474 行） | `CreateMultipartUpload` / `ListParts` / `getSignedUrl(UploadPartCommand)` / `CompleteMultipartUpload` / `AbortMultipartUpload`，删除 `s3-multipart.client.ts` |

- 上传：`event.req.formData()` 实现 `receiveUpload(event, { maxSize, xlsxOnly })`，替代 `FileInterceptor + uploadToDisk`，覆盖主上传与 7 个导入模板端点；
- 类型识别：16 字节魔数映射（jpeg/png/gif/webp/avif/heic/pdf）自维护，zip/xlsx 保留现有 PK 头检测；
- 兼容点：`forcePathStyle` 必开（RustFS/MinIO）；中文文件名 `Content-Disposition` 保持 RFC 5987 编码；前端直传/分片协议零改动。

### 4.11 SSE、上传、队列

- SSE：`createEventStream(event)`，25s `pushComment('keep-alive')` 心跳，Redis 订阅 → `push({ data })`；帧格式（`data:` + 空行）与现有前端 `useNoticeStream` / `useImport` 一致；
- 上传：单文件 20MB、导入 10MB、xlsx 头校验在 `receiveUpload` 内执行，错误码与现状一致；
- 队列：无面板，仅保留 Worker 与投递；定时任务由 BullMQ Job Scheduler 驱动，孤儿清理作为内置任务注册，支持管理端增删改查与手动执行。

### 4.12 配置（c12 读取根目录 YAML）

- 文件：根目录 `.config.dev.yaml` / `.config.prod.yaml`，均入库，只放非敏感默认值：
  - dev：本机 host/端口、`drizzle.debug: true`、`mail.transport: log`、模板目录 `resource/mail/templates`；
  - prod：容器服务名（`mysql` / `redis` / `rustfs` / `openobserve`）、端口、桶名与公开地址、模板目录 `mail/templates`、`drizzle.debug: false`；
  - 密钥（DB/S3 凭证、SMTP 密码、OpenObserve 凭证、RSA PEM 路径）不进 YAML，继续由 `.env.deploy` / compose `environment` 注入。
- 读取（`server/compat/config.ts`，首次导入即顶层 `await`，失败即启动失败）：

```ts
const appEnv = APP_ENV === AppEnvEnum.PROD
  ? 'prod'
  : 'dev'
const { config } = await loadConfig<AppConfig>({
  cwd: cwd(),
  configFile: `.config.${appEnv}`, // 不带扩展名，由 c12 按 .yaml/.yml/... 探测
  configFileRequired: true, // dev 文件入库，缺失同样尽快暴露；prod 缺失必须启动失败
  envName: false, // 不启用 $dev/$prod 键，环境切换靠文件
  dotenv: false,
  rcFile: false,
  packageJson: false,
  overrides: envOverrides(), // 环境变量 > YAML（defu 合并，overrides 优先）
  schema: AppConfigSchema, // zod 4 实现 Standard Schema，启动期校验
})
```

- 已验证行为（c12 4.0.0-rc.4 源码 + 本机实测）：
  - `configFile: '.config.dev'` 经 `tryResolve` 按扩展名探测，正确命中 `.config.dev.yaml`（dotfile 无特殊处理）；
  - 依次尝试 `cwd/<name>{ext}`、`cwd/.config/<name>`、`cwd/.config/<name 去掉 .config>`，本方案不使用 `.config/` 目录形式；
  - YAML 由 c12 自带的 `confbox` 解析，无需额外 `yaml` 依赖；
  - `configFileRequired` 在文件无法解析时抛错；`schema` 走 Standard Schema 校验并以默认值/transform 输出。
- 形状：`getConfig(): AppConfig` 单例，命名空间与现 `IConfig` 对齐（`appName`、`redis`、`drizzle`、`mail`、`storage`、`storage-cleanup`、`xlt-token`、`cache`、`captcha`、`logger`、`telemetry`）；删除全部 `registerAs` 工厂与 `match(APP_ENV)` 分支，环境差异改由两个 YAML 表达。`APP_ENV` 仅保留行为分支（Swagger、模板缓存、密码过期等）。
- 环境变量覆盖映射（未设置或空串不覆盖）：

| YAML 路径 | 环境变量 |
| --- | --- |
| `appName` | `APP_NAME` |
| `redis.{host,port,db,password}` | `REDIS_{HOST,PORT,DB,PASSWORD}` |
| `drizzle.connection.{host,port,user,password,database}` | `DB_{HOST,PORT,USER,PASSWORD,NAME}` |
| `storage.s3.{endpoint,publicUrl,bucket,accessKeyId,secretAccessKey}` | `S3_{ENDPOINT,PUBLIC_URL,BUCKET,ACCESS_KEY,SECRET_KEY}` |
| `mail.{transport,smtp.*,from,replyTo,publicUrl,templateDir}` | `MAIL_*`、`APP_PUBLIC_URL` |
| `telemetry.*` | `TELEMETRY_ENABLED`、`OPENOBSERVE_*`、`OTEL_*` |
| `storage-cleanup.*` | `STORAGE_CLEANUP_*` |

- 校验：`server/configs/config.schema.ts` 用 zod 定义必填项与默认值（端口范围、`mail.transport: smtp` 时 smtp 必填、`publicUrl` 非空等），失败信息带字段路径。
- 热更新：不做 `watchConfig`，模块级单例；改 YAML 需重启（dev 成本可接受）。
- 部署：`copyDeployFiles` 增加 `['.config.prod.yaml', '.config.prod.yaml']`，落到 `.server/.config.prod.yaml`；Docker `COPY --from=build /app/.server ./` 后位于 `/app/.config.prod.yaml`，运行 cwd=`/app` 正好命中。`.config.dev.yaml` 不进产物；compose `environment` 现有变量继续作为覆盖生效，无需改动。

## 5. 阶段计划

| 阶段 | 内容 | 出口条件 | 人天 |
| --- | --- | --- | --- |
| P0 基线 | golden OpenAPI（Nest 现输出）、`apiDefinitions.ts` 124 key、4 个邮件模板快照、S3 预签名/直传/分片接口基线；验证 alova 对 OpenAPI 3.1 的兼容 | 基线可重放 | 1 |
| P1 骨架 + libs | h3 入口改造与遗留兜底、ALS、错误映射、compat 层（含 c12 配置加载 + zod schema）、自研遥测中间件、s3/mail 两个 lib；先迁 `current-user/info` 做金样 | 金样接口逐字段一致；`.config.dev.yaml` 可直接启动，prod 缺文件/缺必填字段 fail-fast | 4–5 |
| P2 横切管道 | token → permission → passwordExpired → validation → oper/login log；auth + current-user 整组验证 | 401/403/PASSWORD_EXPIRED 与基线一致 | 2.5–3.5 |
| P3 业务迁移 | 按 tag 分批迁移（每批一个 PR），每批跑 gen:apis diff + 冒烟；上传端点替换为 `receiveUpload` | 已迁移 tag 从 Nest 删除且无 404 | 7–9 |
| P4 特殊链路 | SSE、孤儿清理、直传/分片联调、邮件 SMTP 联调 | SSE 帧一致；上传/分片/秒传/压缩裁剪通过 | 3–4 |
| P5 拆除 ✅ | 删兜底与 Nest 入口、`@nestjs/*` 及相关依赖、`reflect-metadata`、legacy decorators、`traceDeps`；CI 加 golden 校验（`.github/workflows/ci.yml`） | `LEGACY_PREFIXES` 为空，依赖树无 Nest | 1.5–2 |

合计约 19–24 人天。

## 6. 验收清单

- [ ] `pnpm gen:apis` 零 diff（key 集合、参数、响应字段），OpenAPI 3.1 下 alova 生成正常
- [ ] 登录 → 权限 → 密码过期 → 校验 → 错误体（400/401/403/404/500）逐条对齐基线
- [ ] 无 429 限流响应；`/bull-ui` 返回 404；环境变量中无 `BASIC_AUTH_*` / `RATE_LIMIT_*`
- [ ] 操作日志/登录日志落库字段与掩码一致；队列任务正常消费（无面板）
- [ ] 上传：20MB 限制、类型伪装拒绝、xlsx 头校验、压缩/裁剪、直传秒传、分片续传/中止、私密文件 5 分钟签名
- [ ] SSE：心跳与消息帧一致（浏览器实测公告流与导入进度）
- [ ] 一次请求在 OpenObserve 可见 server span + mysql/redis 子 span，pino 日志带同一 `trace_id`
- [x] 遗留入口已拆除：`server/entry.ts`、`serverEntry`、`@nestjs/*` 与 `nestjs-*` 依赖均不存在
- [ ] 配置：`.config.dev.yaml` 本地启动正常；prod 镜像内 `.config.prod.yaml` 生效，删文件或清空必填字段时启动失败；`DB_HOST` / `S3_BUCKET` 等环境变量覆盖生效；YAML 中无任何密钥

## 7. 风险与应对

| 风险 | 应对 |
| --- | --- |
| 登录/注册/激活重发/忘记密码/测试邮件失去应用层限流 | 网关层 nginx `limit_req` 兜底；登录保留验证码；写入 README「已知缺口」 |
| 邮件模板引擎切换的转义差异 | P0 模板快照，改造后 diff 为 0 |
| OpenAPI 3.1 与 alova codegen 差异 | P0 先验证，必要时对生成器做兼容处理 |
| h3 `defineValidatedHandler` 标注 experimental | 锁定 h3 版本并随 Nitro 同步升级；P0 金样 + golden OpenAPI 回归覆盖其校验/文档行为 |
| 文档模块直接 import handler（失去懒加载） | 仅 spec 路由首次请求时触发加载并缓存；启动耗时影响可接受，不引入其他副作用 |
| S3 错误码/文案与旧实现不一致 | 在 `lib/s3` 内统一映射；直传/分片前端协议零改动并真浏览器回归 |
| 双栈连接池翻倍 | `compat/db.ts` 单例供两侧共用 |
| 20MB 内存缓冲的并发压力 | 维持现有上限；必要时改流式 PutObject |
| SSE 无法经遗留兜底转发 | SSE 直接由 h3 `createEventStream` 处理，不进入兜底 |
| 队列失去 UI 后的排障效率 | 依赖 OpenObserve 日志与落库；后续可补 BullMQ 指标，不在本次范围 |
| 配置双来源（YAML / env）漂移 | 覆盖映射表为唯一契约；启动日志打印 `appEnv` 与配置文件路径（不打印值）；prod 必填缺失 fail-fast |
| `.config.prod.yaml` 未随产物发布 | `copyDeployFiles` + 镜像冒烟；本地 `pnpm preview` 从 `.server` 启动验证 |
| 敏感值误写入 YAML 并入库 | 只允许非敏感默认值，密钥统一走环境变量；评审 + README 说明 |
| c12 版本与 Nitro 内置版本漂移 | 直接依赖锁 `4.0.0-rc.4`，升级 Nitro 时同步升级并回归 |

## 8. README 更新记录（已完成）

- 技术栈表：框架、存储、邮件、队列、鉴权依赖改为 h3 / AWS SDK / nodemailer / 原生 BullMQ / `@xlt-token/core`；
- 架构图与目录结构：服务端为 Nitro 文件路由，移除 Nest 模块与遗留入口；
- 配置说明：`.config.dev.yaml` / `.config.prod.yaml` + 环境变量覆盖；`.env.deploy` 只保留密钥与运行时开关；
- 开发约定：新增接口、事务、唯一冲突与导入导出路径更新为 h3 方案。

## 9. 回滚策略

- 迁移按 tag 分 PR，任何一批出问题即回滚该 PR；
- 绞杀期 Nest 入口保持可用，兜底路由确保未迁移路径行为不变；
- P5 已执行；需要回滚时 revert 对应提交，并以 `next` 分支作为对照基线。
