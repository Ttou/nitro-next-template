# 邮件服务技术方案（@nestjs/mail）

> 适用范围：`nitro-next-template` 后台模板  
> 依赖版本：`@nestjs/mail@0.0.2`（仓库已有依赖，当前未接入）  
> 目标：提供可复用、可观测、可重试的事务邮件发送能力，并支撑忘记密码、账号通知、公告通知等业务。

---

## 1. 目标与范围

### 1.1 本期目标

- 基于 `@nestjs/mail` 接入 SMTP 发信，开发环境默认使用日志传输，不真实发信。
- 统一邮件发送入口：业务只声明「邮件类型 + 收件人 + 数据」，不直接依赖 SMTP。
- 发送异步化：通过 BullMQ 队列投递，失败自动重试，避免阻塞登录、找回密码等主流程。
- 邮件模板文件化：使用 `FileTemplateEngine`，支持布局、HTML / 纯文本、后续可按 locale 扩展。
- 邮件日志：记录收件人、模板、状态、重试次数、Message-ID、失败原因，便于排查。
- 安全基线：SMTP TLS、密钥环境变量化、重置密码令牌不落日志、发送接口限流、防收件人枚举。
- 测试能力：使用 `InMemoryMailTransport` 在自动化测试中断言邮件内容。

### 1.2 非目标

- 不实现收件、退信 / 投诉回调（需要邮件服务商 Webhook，后续扩展）。
- 不实现复杂营销邮件、邮件列表、A/B 测试。
- 不引入 `nodemailer`；`@nestjs/mail` 自带 SMTP 客户端与模板引擎。若将来需要更换实现，通过 `MailService` 收口。
- 不在本期实现完整的国际化，模板先按 `zh-CN` 单语言；模板引擎已支持 locale 文件后缀。

---

## 2. 选型与现状

### 2.1 为什么选 `@nestjs/mail`

当前项目已安装 `@nestjs/mail@0.0.2`，但从未引用。该包由 NestJS 官方维护，能力覆盖本项目需求：

| 能力 | `@nestjs/mail` 支持情况 |
| --- | --- |
| SMTP | `SmtpTransport`，支持 STARTTLS / 465 TLS / 连接池 / 超时 / DKIM |
| 服务商 | Resend、Postmark、SendGrid、Amazon SES 传输 |
| 模板 | `FileTemplateEngine`（Handlebars 子集、布局、partials、locale 文件） |
| 类型安全 | `Mailable<TData>` 邮件类，`render()` 返回 subject + template / html |
| HTML 转义 | `html` 标签模板自动转义 |
| 重试 | 内置指数退避重试，按 `permanent` 区分永久失败 |
| 幂等 | `idempotencyKey`，SMTP 下复用 `Message-ID` |
| 可观测 | `MailEvents.events$` 发布 `sent` / `failed` 事件 |
| 测试 | `InMemoryMailTransport`、`LogMailTransport` |

### 2.2 与现有基础设施的结合

- **配置**：沿用 `server/configs/options/*.option.ts` + `ConfigModule` + `match(APP_ENV)` 模式。
- **队列**：沿用 BullMQ（`server/modules/queues`），新增 `mail` 队列，复用现有重试 / Bull Board 能力。
- **数据库**：新增 `sys_mail_log`，沿用 MikroORM `defineEntity`、UUID v7、审计字段约定。
- **日志**：沿用 pino，发送结果带 `messageId` / `mailType` / `durationMs`。
- **权限**：测试发送、邮件日志查询/删除沿用 `PermissionEnum` + 菜单按钮权限。

---

## 3. 总体架构

```mermaid
flowchart LR
  BIZ["业务服务<br/>忘记密码 / 用户创建 / 公告"] --> MS["MailService<br/>创建日志 + 入队"]
  MS --> DB[("sys_mail_log")]
  MS --> Q["BullMQ<br/>mail 队列"]
  Q --> WP["MailProcessor"]
  WP --> ML["Mailer<br/>@nestjs/mail"]
  ML --> T["FileTemplateEngine"]
  ML --> TR{"Transport"}
  TR -->|dev| LOG["LogMailTransport"]
  TR -->|prod| SMTP["SmtpTransport"]
  WP --> DB
  ML --> EV["MailEvents<br/>sent / failed"]
  EV --> OBS["日志 / 指标 / 告警"]
```

### 3.1 分层职责

| 层 | 职责 |
| --- | --- |
| 业务服务 | 生成业务数据（如重置令牌），调用 `MailService.enqueue()`，不关心 SMTP |
| `MailService` | 创建邮件日志、写入队列、提供测试发送入口 |
| `MailProcessor` | 消费队列，调用 `Mailer.send()`，更新日志状态，按 `permanent` 决定是否停止重试 |
| `Mailable` 邮件类 | 每个邮件类型一个类，负责 subject 与模板名 / 上下文 |
| `SmtpTransport` | 真实发信，支持连接池、TLS、DKIM |
| 模板文件 | `resource/mail/templates`，构建时复制到 `.server/mail/templates` |

---

## 4. 配置设计

### 4.1 配置结构

在 `server/configs/config.interface.ts` 增加：

```ts
import type { SmtpTransportOptions } from '@nestjs/mail'
import type { MailRetryOptions } from '@nestjs/mail'

export interface IMailConfig {
  /** 开发环境用 log，生产用 smtp */
  transport: 'log' | 'smtp'
  /** 默认发件人，如 `Nitro Template <no-reply@example.com>` */
  from: string
  replyTo?: string
  /** 模板目录（绝对路径） */
  templateDir: string
  /** 内置重试；队列模式下建议 false，由 BullMQ 统一重试 */
  retry: false | MailRetryOptions
  smtp?: SmtpTransportOptions
}
```

`IConfig` 增加 `'mail': IMailConfig`。

### 4.2 环境变量

| 变量 | 说明 | 示例 |
| --- | --- | --- |
| `MAIL_TRANSPORT` | `log` / `smtp`，开发默认 `log` | `smtp` |
| `MAIL_FROM` | 默认发件人 | `Nitro <no-reply@example.com>` |
| `MAIL_REPLY_TO` | 默认 Reply-To，可选 | `support@example.com` |
| `MAIL_HOST` | SMTP 主机 | `smtp.example.com` |
| `MAIL_PORT` | 端口，默认 `587` | `465` |
| `MAIL_SECURE` | 是否直接从 TLS 开始，`465` 通常为 `true` | `true` |
| `MAIL_USER` / `MAIL_PASS` | SMTP 凭证 | — |
| `MAIL_TEMPLATE_DIR` | 覆盖模板目录，可选 | — |
| `APP_PUBLIC_URL` | 邮件内链接的站点地址 | `https://admin.example.com` |

### 4.3 配置工厂

新增 `server/configs/options/mail.option.ts`：

```ts
import type { MailModuleOptions, MailOptionsFactory } from '@nestjs/mail'
import type { IConfig } from '../config.interface'
import { FileTemplateEngine, LogMailTransport, SmtpTransport } from '@nestjs/mail'
import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { APP_ENV, AppEnvEnum } from '~server/enums'

@Injectable()
export class MailOptions implements MailOptionsFactory {
  constructor(private readonly configService: ConfigService) {}

  createMailOptions(): MailModuleOptions {
    const config = this.configService.getOrThrow<IConfig['mail']>('mail')

    return {
      transport: config.transport === 'log'
        ? new LogMailTransport()
        : new SmtpTransport({
            ...config.smtp,
            // 生产建议开启连接池
            pool: config.smtp?.pool ?? true,
          }),
      templates: new FileTemplateEngine({
        dir: config.templateDir,
        layout: 'layout',
        // 生产开启缓存，开发改模板无需重启
        cache: APP_ENV === AppEnvEnum.PROD,
      }),
      from: config.from,
      replyTo: config.replyTo,
      // 队列模式由 BullMQ 重试，避免双重退避
      retry: false,
    }
  }
}
```

> `MailModule` 默认 `isGlobal: true`，`Mailer` 可直接注入任意模块。开发环境 `LogMailTransport` 会把收件人与标题打到日志，正文只在 debug 级别输出；禁止在生产开启。

### 4.4 生产环境校验

生产环境缺少 `MAIL_HOST` / `MAIL_FROM` / `MAIL_USER` / `MAIL_PASS` 时应在启动阶段直接失败，与现有 RSA 密钥缺失即失败的策略一致，避免运行时才发现无法发信。

---

## 5. 模块与目录规划

```
server/
├── mail/
│   ├── mail.module.ts          # 注册 MailModule.forRootAsync + MailService + 日志服务
│   ├── mail.service.ts         # enqueue / sendNow / preview
│   ├── mail-log.service.ts     # 邮件日志读写
│   └── mails/
│       ├── reset-password.mail.ts
│       ├── user-created.mail.ts
│       ├── notice-published.mail.ts
│       └── index.ts            # MAIL_REGISTRY
├── queues/
│   └── mail.processor.ts       # BullMQ 消费者
├── apis/mail/
│   ├── mail.controller.ts      # 测试发送、邮件日志分页
│   └── mail.module.ts
db/entities/sys-mail-log.entity.ts
resource/mail/templates/
├── layout.html
├── reset-password.html
├── reset-password.txt
├── user-created.html
└── notice-published.html
```

`MailModule.forRootAsync(mailModuleAsyncOptions)` 注册在 `AppModule`，与 `ExcelModule`、`HashModule` 同级；`MailService` 导出供业务注入。

> `noticePublished` 为预留邮件类型，本期不接入公告发布触发；实际落地先实现 `resetPassword`、`userCreated`、`test` 三类。

### 5.1 构建期模板复制

`FileTemplateEngine` 从文件系统读取模板，Nitro 打包后源码目录不存在，因此需要把模板带进产物：

在 `nitro.config.ts` 的 `copyDeployFiles` 增加：

```ts
'resource/mail',
```

`resource/` 下的内容按规则落到 `.server/` 根目录，最终为 `.server/mail/templates`。运行时按环境取目录：

```ts
templateDir: env.MAIL_TEMPLATE_DIR
  ?? (APP_ENV === AppEnvEnum.DEV
    ? join(cwd(), 'resource/mail/templates')
    : join(cwd(), 'mail/templates'))
```

---

## 6. 队列与发送流程

### 6.1 新增队列

`server/modules/queues/queues.constant.ts` 增加：

```ts
export const QueueNameEnum = Enum({
  LOGIN_LOG: 'login_log',
  OPER_LOG: 'oper_log',
  STORAGE_ORPHAN: 'storage_orphan',
  MAIL: 'mail',
} as const)
```

复用现有 `QueueForRegister` 的默认重试策略（3 次、指数退避）。邮件任务建议单独设置更高重试次数：

```ts
{
  name: 'mail',
  defaultJobOptions: {
    attempts: 5,
    backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: { age: 2 * 24 * 60 * 60, count: 1000 },
    removeOnFail: { age: 7 * 24 * 60 * 60, count: 1000 },
  },
}
```

### 6.2 任务数据结构

```ts
export interface MailQueueData {
  logId: string
  mailType: MailType
  to: string | string[]
  cc?: string[]
  bcc?: string[]
  locale?: string
  data: unknown
}
```

- `logId` 同时作为 BullMQ `jobId` 与 `Mailer.send` 的 `idempotencyKey`，重复入队 / 重试时保持同一 `Message-ID`。
- `data` 中可能含重置令牌等短期敏感值；Redis 必须设置访问控制，日志只记录 `mailType` 与业务主键，不记录 `data` 原文。

### 6.3 MailService

```ts
async enqueue(input: EnqueueMailInput) {
  const log = await this.mailLogService.createQueued(input)

  try {
    await this.mailQueue.add('send', {
      ...input,
      logId: log.id,
    }, {
      jobId: log.id,
    })
  }
  catch (error) {
    await this.mailLogService.markFailed(log.id, error)
    throw error
  }

  return log.id
}
```

### 6.4 MailProcessor

```ts
@Processor(QueueNameEnum.MAIL, { concurrency: 5 })
export class MailProcessor extends WorkerHost {
  async process(job: Job<MailQueueData>) {
    const MailClass = MAIL_REGISTRY[job.data.mailType]
    const logId = job.data.logId

    await this.mailLogService.markSending(logId, job.attemptsMade + 1)

    try {
      const result = await this.mailer.send(MailClass, {
        to: job.data.to,
        cc: job.data.cc,
        bcc: job.data.bcc,
        locale: job.data.locale,
        data: job.data.data,
        idempotencyKey: job.id,
      })

      await this.mailLogService.markSent(logId, result)

      return result
    }
    catch (error) {
      await this.mailLogService.markFailed(logId, error)

      // 5xx、凭证错误等重试也不会成功，交给 BullMQ 进入失败队列
      if (error instanceof MailError && error.permanent) {
        throw new UnrecoverableError((error as Error).message)
      }

      throw error
    }
  }
}
```

### 6.5 重试职责划分

| 失败类型 | 处理方式 |
| --- | --- |
| SMTP 4xx、连接超时、限流 | BullMQ 指数退避重试 |
| SMTP 5xx、收件人永久拒绝、认证失败 | `UnrecoverableError`，不重试 |
| 进程崩溃 / 重启 | BullMQ 自动恢复未完成任务 |
| 重复投递 | `jobId = logId` + `idempotencyKey`，SMTP 下复用 `Message-ID` |

> `Mailer` 自带重试在队列模式下必须关闭（`retry: false`），否则会与 BullMQ 叠加放大发送量。

---

## 7. 模板设计

### 7.1 目录与命名

```
resource/mail/templates/
├── layout.html             # 统一页头 / 页脚，使用 {{{ body }}}
├── reset-password.html
├── reset-password.txt
├── user-created.html
└── notice-published.html
```

- HTML 模板使用 `{{ name }}` 自动转义；需要原样 HTML 时使用 `{{{ raw }}}`。
- 纯文本模板可选；没有 `.txt` 时 `Mailer` 会从 HTML 推导文本。
- 未来接入 i18n 时使用 `reset-password.zh-CN.html`、`reset-password.en.html`，调用 `send(..., { locale })` 即可。
- 开发环境 `cache: false`，修改模板无需重启；生产开启缓存。

### 7.2 邮件类

```ts
export interface ResetPasswordMailData {
  userName: string
  resetUrl: string
  expiresMinutes: number
}

@Injectable()
export class ResetPasswordMail implements Mailable<ResetPasswordMailData> {
  render(data: ResetPasswordMailData) {
    return {
      subject: '重置密码',
      template: 'reset-password',
      context: {
        userName: data.userName,
        resetUrl: data.resetUrl,
        expiresMinutes: data.expiresMinutes,
      },
    }
  }
}
```

`MAIL_REGISTRY` 统一维护类型映射：

```ts
export const MAIL_REGISTRY = {
  resetPassword: ResetPasswordMail,
  userCreated: UserCreatedMail,
  noticePublished: NoticePublishedMail,
} as const

export type MailType = keyof typeof MAIL_REGISTRY
```

### 7.3 内容安全

- 模板上下文只放已格式化、已转义的数据。
- 用户昵称、公告标题等进入 HTML 的位置统一用 `{{ }}`。
- 富文本公告若必须原样渲染，先在业务侧完成 `sanitizeHtml`，再通过 `html` / `SafeHtml` 传入，不使用 `{{{ }}}` 直接渲染用户输入。
- 附件路径禁止来自用户输入；需要附件时使用 Buffer 或受控路径。

---

## 8. 邮件日志

### 8.1 表结构 `sys_mail_log`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | uuid v7 | 主键，同时作为队列 jobId |
| `mailType` | enum / varchar | 邮件类型，对应 `MAIL_REGISTRY` |
| `toAddress` | text | 收件人，多个逗号分隔 |
| `ccAddress` / `bccAddress` | text nullable | 抄送 / 密送 |
| `subject` | varchar nullable | 发送成功后回填 |
| `template` | varchar | 模板名 |
| `status` | enum | `queued` / `sending` / `sent` / `failed` |
| `attempts` | int | 已尝试次数 |
| `messageId` | varchar nullable | 本系统生成的 Message-ID |
| `providerMessageId` | varchar nullable | SMTP 队列号或服务商 ID |
| `errorMsg` | text nullable | 失败原因（截断、脱敏） |
| `bizType` / `bizId` | varchar nullable | 业务来源，如 `user` / `notice` |
| `createdAt` / `sentAt` | datetime | 创建 / 成功时间 |

索引：`status + createdAt`、`mailType + createdAt`、`toAddress` 前缀可选。

### 8.2 日志脱敏

- 不记录 SMTP 密码、重置令牌、完整邮件 HTML。
- `errorMsg` 过滤认证信息与令牌参数。
- 邮件正文仅在开发环境 `LogMailTransport` 输出，生产只记录元数据。
- 建议保留 30 天，超期由定时任务清理（可复用 BullMQ 调度器）。

---

## 9. 接口设计

### 9.1 管理端

| 方法 | 路径 | 说明 | 权限 |
| --- | --- | --- | --- |
| `POST` | `/api/system/mail/test` | 发送测试邮件，直接调用 `Mailer.send`，同步返回结果 | `sys.menu.system.mail.test` |
| `POST` | `/api/system/mail/log/findPage` | 邮件日志分页 | `sys.menu.system.mail.findPage` |
| `DELETE` | `/api/system/mail/log/remove` | 删除日志 | `sys.menu.system.mail.remove` |
| `GET` | `/api/system/mail/preview/:template` | 仅开发环境，返回渲染 HTML 预览 | 登录即可 |

测试发送请求体：

```ts
mailTestReqSchema = z.object({
  to: z.email(),
})
```

测试接口需要加入限流（`@Throttle`），并限制单用户每分钟发送次数；开发环境可额外限制收件人白名单。

### 9.2 业务调用

```ts
await this.mailService.enqueue({
  mailType: 'resetPassword',
  to: user.email,
  bizType: 'user',
  bizId: user.id,
  data: {
    userName: user.userName,
    resetUrl: `${publicUrl}/reset-password?token=${token}`,
    expiresMinutes: 15,
  },
})
```

---

## 10. 业务接入点

### 10.1 忘记密码

1. 用户提交邮箱 / 账号。
2. 无论账号是否存在都返回统一提示，防止枚举。
3. 命中用户时复用 `@xlt-token` 的临时令牌（Redis 存储、`consumeTempToken` 原子消费），TTL 15 分钟，一次性使用；令牌不写日志、不落库。
4. 投递 `resetPassword` 邮件。
5. 重置接口校验哈希、过期时间与使用状态，修改密码后失效令牌并踢出在线会话。
6. 同一邮箱 / IP 增加发送频率限制（如 5 分钟 1 次、24 小时 10 次）。

### 10.2 用户创建 / 管理员重置

- 不建议邮件发送明文初始密码。
- 推荐发送「账号已创建」通知，不包含密码；如需自助设置密码，改用一次性设置链接。
- 管理员重置密码可沿用现有重置逻辑，邮件仅作为安全通知。

### 10.3 通知公告

- 公告发布后可选推送给订阅用户；本期可先不接，保留 `noticePublished` 邮件类型。
- 接收人较多时按批入队，控制单任务大小，避免 Redis 大 key。

---

## 11. 安全与合规

### 11.1 SMTP 与域名

- 生产使用 465 TLS 或 587 STARTTLS，禁止 `rejectUnauthorized: false`。
- 配置 SPF、DKIM、DMARC；`SmtpTransport` 支持直接配置 DKIM：

```ts
dkim: {
  domainName: 'example.com',
  keySelector: 'mail',
  privateKey: readFileSync('/path/dkim-private.pem'),
}
```

- 发件域名与站点域名对齐，避免进入垃圾箱。
- 连接池限制并发，避免 SMTP 服务商限流。

### 11.2 内容与权限

- 不提供任意 HTML / 附件发送接口，只允许注册过的 `mailType`。
- 测试接口按权限开放，并做频率限制。
- 收件人统一用 Zod `emailText` 校验。
- 邮件链接使用 `APP_PUBLIC_URL` 拼接，禁止从请求 Host 动态生成，防 Host 头注入。

### 11.3 数据保护

- SMTP 凭证只来自环境变量，不写数据库、不返回前端。
- 重置令牌不写邮件日志、不写 pino 日志；Redis 只保存临时令牌键，需保证 Redis 不暴露公网并配置访问控制。
- 邮件日志中的业务上下文最小化，只记录业务类型与主键，不记录令牌原文。
- Redis 中的队列载荷可能含短期令牌，需保证 Redis 不暴露公网并配置访问控制。

---

## 12. 可观测性

- `MailEvents.events$` 订阅 `sent` / `failed`，输出结构化日志：
  - `mailType`、`messageId`、`recipients`、`attempts`、`durationMs`、`providerMessageId`。
- 建议指标：
  - 发送成功 / 失败数（按 `mailType`、`transport`）
  - 发送耗时 P95
  - 队列积压与失败数（Bull Board 已有）
  - 永久失败告警（SMTP 535 / 5xx）
- 失败日志必须包含 `logId`，便于从管理后台对照。
- 可选：使用 `SmtpTransport.verify()` 做启动自检或低频健康检查；SMTP 握手成本较高，不建议每次 `/health` 都调用。

---

## 13. 测试方案

### 13.1 单元 / 集成

使用 `InMemoryMailTransport` 替换真实传输：

```ts
const mailbox = new InMemoryMailTransport()
const moduleRef = await Test.createTestingModule({
  imports: [AppModule],
})
  .overrideProvider(MailTransport)
  .useValue(mailbox)
  .compile()

await mailService.enqueue({ mailType: 'resetPassword', to: 'a@example.com', data: {...} })
await processor.drain()

const mail = mailbox.assertSent({
  to: 'a@example.com',
  mail: ResetPasswordMail,
})
const token = mail.link('/reset-password').searchParams.get('token')
```

### 13.2 模板预览

- 使用 `mailer.render(ResetPasswordMail, { data })` 输出 HTML，做快照或关键内容断言。
- 开发环境提供 `/api/system/mail/preview/:template`，便于设计走查。

### 13.3 手工验收

- 开发环境 `MAIL_TRANSPORT=log`：日志中可见收件人、主题、正文（仅开发）。
- 生产 / 预发配置真实 SMTP：测试接口发送成功、失败分别验证。
- 关闭 SMTP 模拟 5xx，确认日志状态为 `failed` 且不无限重试。
- 重复入队同一 `logId`，确认不会产生两封邮件（SMTP 下至少 Message-ID 一致）。

---

## 14. 实施步骤

1. **配置与模块**：增加 `IMailConfig`、`mail.option.ts`、`MAIL_*` 环境变量；注册 `MailModule`；生产缺配置启动失败。
2. **模板与邮件类**：建立 `resource/mail/templates`、`layout.html`、测试邮件类；开发环境日志传输验证渲染。
3. **发送服务**：实现 `MailService.enqueue`、`MailProcessor`、`sys_mail_log` 与 `mail` 队列；接入 Bull Board。
4. **管理接口**：测试发送、日志分页 / 删除、开发预览；补充权限点与菜单种子。
5. **业务接入**：忘记密码（含令牌与限流）、用户创建通知、公告通知（可选）。
6. **运维**：DKIM / SPF / DMARC、日志保留清理、指标与告警。
7. **测试补齐**：InMemoryMailTransport 集成测试、模板渲染断言、失败重试验证。

### 验收标准

- 开发环境无需真实 SMTP 即可看到完整邮件内容。
- 生产环境配置缺失时启动失败并给出明确提示。
- 忘记密码流程不泄露账号是否存在，令牌一次性且过期失效。
- 队列失败可按 `permanent` 正确区分，永久失败不重复重试。
- 邮件日志可查询、可按状态筛选、可删除，且不包含令牌与密码。
- 测试 / 单元测试不产生真实外发邮件。

---

## 15. 风险与备选方案

| 风险 | 应对 |
| --- | --- |
| `@nestjs/mail@0.0.2` 版本较新，API 可能变化 | 固定版本；所有调用收口到 `MailService` / `Mailable`，升级只改一层 |
| 模板文件在 Nitro 产物中丢失 | `nitro.config.ts` 复制 `resource/mail`；启动时校验模板目录存在 |
| SMTP 服务商限流 / 退信 | 连接池限额、BullMQ 退避、永久失败告警；后续接服务商 Webhook |
| Redis 中暂存重置令牌 | Redis 不暴露公网、最小权限；队列任务完成即删除，不设置过长保留期 |
| 队列与 Mailer 双重重试 | 队列模式下 `retry: false`，只由 BullMQ 重试 |
| 邮件被判定垃圾邮件 | SPF / DKIM / DMARC、稳定发件域名、控制发送频率与内容质量 |
| 未来需要多租户 / 多语言 | `Mailable` 已接收 `locale`，模板引擎支持 locale 后缀；配置可按租户拆分 |

---

## 16. 环境变量清单

```dotenv
# 开发：日志输出，不真实发信
MAIL_TRANSPORT=log

# 生产：SMTP
MAIL_TRANSPORT=smtp
MAIL_HOST=smtp.example.com
MAIL_PORT=465
MAIL_SECURE=true
MAIL_USER=no-reply@example.com
MAIL_PASS=******
MAIL_FROM=Nitro Template <no-reply@example.com>
MAIL_REPLY_TO=support@example.com
APP_PUBLIC_URL=https://admin.example.com

# 可选
MAIL_TEMPLATE_DIR=/app/mail/templates
```

生产环境建议将 `MAIL_PASS` 放入部署平台的 Secret 管理，不写入仓库或镜像层。
