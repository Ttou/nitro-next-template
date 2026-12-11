# 功能缺口与规划

> 基于当前代码扫描整理，与 [README「已知缺口与规划」](../README.md#已知缺口与规划) 保持同步。
> 每条缺口都标注了判定依据，便于二次开发时快速定位，不必通读代码。

## 结论摘要

模板已经覆盖后台管理系统的核心闭环：登录鉴权、用户 / 角色 / 菜单 / 部门 / 岗位、字典 / 参数、通知公告、邮件、文件存储、导入导出、日志审计、缓存与服务监控、定时任务、审批（工作流编排）、OpenAPI 文档与 OpenObserve 可观测性。

剩余缺口按优先级分为三档：

- **P0（上生产前必须补齐）**：业务模块自动化测试、提交守卫
- **P1（能力补强）**：短信通道、数据备份与恢复
- **P2（按需扩展）**：代码生成器、MFA / SSO、第三方消息渠道、WebSocket、多租户、i18n、K8s 清单、第三方错误上报

## 已补齐：审批管理（P0）

审批已从缺口移出，P0 闭环落地并通过全链路验收，后续只余 P1 增强：

- 数据与接口：`db/entities/sys-approval-*.entity.ts`、`server/apis/approval/`（模板 / 实例 / 任务三组接口，17 个路由）
- 编排：`server/apis/approval/approval.workflow.ts`（`@nestjs/workflows`），执行器 `server/modules/workflow/mikro-orm.executor.ts` + 契约测试 `mikro-orm.executor.spec.ts`
- 前端：`web/views/biz/approval/`（我的申请 / 待我审批 / 我审批的 / 审批模板）
- 验收：发起 → 或签通过 → `APPROVED`/`completed`；驳回必填意见 → `REJECTED`；撤回 → `CANCELED`/`cancelled`；并发双击 409；重启恢复；事务联动（发起或同意的注入失败均不落库、无信号残留）；30s 提醒不推进节点；非参与人 403、停用模板不可发起
- P1 已补：会签（`ALL`，全部同意才推进）、转交（任务原地改派，记录 `TRANSFER` 日志与 `fromTaskId`）、转交候选人接口、待办 SSE 推送与顶栏角标（`GET /api/approval/stream` + Redis Pub/Sub）、抄送（模板配置抄送人，发起展开到 `sys_approval_cc`，打开详情即已读）、邮件通知（待办 / 结果 / 超时提醒三个模板）、失败实例一键 retry（`WorkflowEvents` 同步 `workflow_status`）、就绪检查 `workflow` 指示器
- 表单：模板表单改用 `@form-create/designer` 设计器产出规则存入 `form_schema`，发起时 `<form-create>` 按规则渲染；服务端 `validateFormData()` 按类型 / 校验规则兜底复核；上传控件接私有附件直传，表单值存文件记录
- P1 已全部补齐；P2 已落地条件分支（节点条件存 json，提交时按表单值过滤快照节点并记录 `skippedNodes`）、发起人自选审批人（发起页选人、提交时冻结进快照）与驳回后重新提交（新实例记录 `resubmit_from_id`），其余加签、审批效率统计等见 [审批管理开发方案](approval-plan.md) §8.3

## 现状校正：定时任务已实现

早期文档将「定时任务管理」列为缺口，实际已完整实现，本次已从缺口中移除：

- 接口：`server/apis/monitor/job/job.controller.ts`（分页、创建、更新、启停、手动执行、处理器选项）
- 调度：`server/modules/queues/job.scheduler.ts`（BullMQ + cron，数据库为准、重启对齐）
- 日志：`server/apis/monitor/job-log/` 与前端 `web/views/biz/monitor/job`、`web/views/biz/monitor/job-log`

## 已补齐：日志自动清理

登录日志与操作日志已支持按保留天数自动清理，不再列为缺口：

- 配置：Nacos `log-retention`（`enabled` / `every` / `retentionDays`）
- 调度：`server/modules/queues/log-retention.scheduler.ts`（BullMQ Job Scheduler，多实例不叠加）
- 执行：`server/modules/queues/log-retention.service.ts` 按 `operateTime` 删除过期日志

## 已补齐：Nacos 配置热更新

配置中心已支持变更监听，不再列为缺口：

- 监听：`nestjs-modules/nacos/nacos.config.service.ts` 提供 `watch()`，SDK 负责长轮询与断线重连
- 校验与应用：`server/config/config-reloader.ts` 校验失败时保留旧配置；只热更 `log-retention`、`storage-cleanup`
- 调度器：两个 BullMQ 调度器订阅 `CONFIG_CHANGES`，配置变更后自动重新对齐排期
- 需重启的配置：`appName`、`redis`、`mikro-orm`、`mail`、`storage`、`rate-limit`，变更时记录告警

## 已补齐：健康检查

进程存活与依赖可用性已可探活，不再列为缺口：

- 接口：`server/apis/health/`，基于 `@nestjs/terminus`；`GET /api/health/live` 只反映进程可响应（liveness），`GET /api/health` 探测 MySQL / Redis / 对象存储（readiness）
- 语义：任一项 down 时就绪接口返回 503，响应体按 terminus 约定分 `info` / `error` / `details`，附逐项 `responseTime` 与失败原因
- 保护：标记 `@XltIgnore` / `@SkipThrottle`，探针不受鉴权与限流影响；内置指示器探 MySQL，Redis 与对象存储为自定义指示器，单项 3 秒超时

## 已补齐：文件在线预览

文件管理页已支持弹窗内在线预览，不再列为缺口：

- 组件：`web/components/FilePreview/`，基于 `@file-viewer/vue3`，通过 `open({ url, name })` 打开
- 渲染器：`@file-viewer/preset-office`（PDF / Word / Excel / PPT / OFD / OpenDocument）+ `@file-viewer/preset-lite`（文本 / Markdown / 代码 / 图片 / 音视频），`rendererMode: 'replace'`
- 接入：`web/views/biz/system/storage/index.vue` 的「预览」改为先换取公开 / 签名地址再在弹窗渲染；主题跟随偏好设置的暗色开关，弹窗 `destroy-on-close` 保证卸载时释放 Worker
- 边界：纯浏览器端渲染，不做服务端转码；装配之外的格式（如压缩包、CAD）会提示缺少对应 preset

## 已补齐：CI

推送与 PR 已自动校验，不再列为缺口：

- 配置：`.github/workflows/ci.yml`，`main` / `next` 分支的 push 与全部 PR 触发，同一分支新提交会取消上一次未跑完的任务
- 步骤：安装 pnpm 12 与 `.node-version` 指定的 Node → `pnpm install --no-frozen-lockfile` → `pnpm lint` → `pnpm typecheck` → `pnpm build:web` → `pnpm build:server`
- 说明：仓库不提交 `pnpm-lock.yaml`，安装只能现场解析依赖；构建所需的 `resource/` 密钥与邮件模板均已入库，CI 无需额外准备

## 缺口明细

### P0：工程化

| 缺口 | 现状与依据 | 建议 |
| --- | --- | --- |
| 自动化测试 | 有 `pnpm test`（`node --test` + jiti）与工作流执行器契约测试（7 例），其余业务模块无单测 | 沿用现有 `node --test` 约定补齐；优先覆盖鉴权、数据权限、导入任务、存储签名等关键链路 |
| 提交守卫 | 无 `.husky`、lint-staged、commitlint | 提交前 lint-staged，commit-msg 校验 emoji 提交规范 |

### P1：能力补强

| 缺口 | 现状与依据 | 建议 |
| --- | --- | --- |
| 短信通道 | 全仓无短信实现，验证码仅图形一种，忘记密码只有邮件 | 抽象通知通道接口，先接短信服务商，再复用验证码 / 忘记密码流程 |
| 数据备份与恢复 | 无数据库备份 / 恢复脚本或调度任务 | 提供备份脚本与定时任务，恢复流程写入部署文档 |

### P2：按需扩展

| 缺口 | 现状与依据 | 建议 |
| --- | --- | --- |
| 代码生成器 | 新增模块需手写 entity → DTO → API → 页面四层 | 基于现有 DTO 单一数据源约定生成四层骨架 |
| 安全增强 | 无 MFA / TOTP、OAuth2 / SSO；在线用户可强制下线，但无登录设备 / IP 白名单 | 按合规要求选择接入，优先 MFA 与异常登录提醒 |
| 消息渠道 | 仅邮件与站内信，无短信、企业微信、钉钉、飞书通道 | 与短信通道共用通知抽象 |
| 实时通信 | 无 `@nestjs/websockets` / Gateway，通知公告仅 SSE 推变更信号 | 需要双向通信时再引入 WebSocket |
| 多租户 | 无 tenant 相关代码与数据隔离 | 涉及实体、数据权限、缓存键的全局改造，需单独立项 |
| 国际化 | 无 vue-i18n / 服务端多语言 | 有出海需求时再引入 |
| 审批增强 | P1 已全部补齐（或签、会签、转交、抄送、SSE 待办、邮件通知、失败 retry、健康检查）；P2 已落地条件分支、发起人自选与驳回重提，待做加签与效率统计 | 按 [审批管理开发方案](approval-plan.md) §8.3 排期 |
| 部署清单 | 仅有 `Dockerfile` 与仅含基础设施的 `docker-compose.yml` | 需要 Kubernetes 时补充 Deployment / Service / Ingress / Helm |
| 错误上报 | 仅写自建 OpenObserve，无 Sentry 等第三方通道与告警 | 按运维体系选择接入 |

## 建议实施顺序

1. **测试 + 提交守卫**：`lint` / `typecheck` / `build` 与 CI 已就绪，接入成本最低、收益最大。
2. **短信通道**：与现有邮件 / 验证码体系对齐，替换成本可控。
3. **代码生成器**：减少后续业务模块的重复四层代码。

## 证据索引

- CI：`.github/workflows/ci.yml`
- 审批实现：`server/apis/approval/`、`server/modules/workflow/`、`web/views/biz/approval/`
- 审批方案与验收口径：`docs/approval-plan.md`（P1 / P2 见 §8.2、§8.3）
- 健康检查：`server/apis/health/`
- 配置变更监听：`nestjs-modules/nacos/nacos.config.service.ts`、`server/config/config-reloader.ts`
- 文件预览：`web/components/FilePreview/`、`web/views/biz/system/storage/index.vue`
- 定时任务实现：`server/apis/monitor/job/`、`server/modules/queues/job.scheduler.ts`
- 定时任务前端：`web/views/biz/monitor/job/`、`web/views/biz/monitor/job-log/`
