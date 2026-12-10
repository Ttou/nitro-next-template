# 功能缺口与规划

> 基于当前代码扫描整理，与 [README「已知缺口与规划」](../README.md#已知缺口与规划) 保持同步。
> 每条缺口都标注了判定依据，便于二次开发时快速定位，不必通读代码。

## 结论摘要

模板已经覆盖后台管理系统的核心闭环：登录鉴权、用户 / 角色 / 菜单 / 部门 / 岗位、字典 / 参数、通知公告、邮件、文件存储、导入导出、日志审计、缓存与服务监控、定时任务、OpenAPI 文档与 OpenObserve 可观测性。

剩余缺口按优先级分为三档：

- **P0（上生产前必须补齐）**：自动化测试、CI、提交守卫、健康检查
- **P1（能力补强）**：短信通道、Nacos 配置热更新、数据备份与恢复
- **P2（按需扩展）**：代码生成器、文件在线预览、MFA / SSO、第三方消息渠道、WebSocket、多租户、i18n、工作流、K8s 清单、第三方错误上报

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

## 缺口明细

### P0：工程化

| 缺口 | 现状与依据 | 建议 |
| --- | --- | --- |
| 自动化测试 | 全仓无 `*.spec.ts` / `*.test.ts`，无 vitest / jest 配置，`package.json` 无 `test` 脚本 | 引入 Vitest；优先覆盖鉴权、数据权限、导入任务、存储签名等关键链路 |
| CI | 无 `.github` / `.gitlab-ci.yml` | 提交后自动执行 `lint`、`typecheck`、`build:server`、`build:web`、测试 |
| 提交守卫 | 无 `.husky`、lint-staged、commitlint | 提交前 lint-staged，commit-msg 校验 emoji 提交规范 |

### P0：运维

| 缺口 | 现状与依据 | 建议 |
| --- | --- | --- |
| 健康检查 | `server/apis/health` 为空目录，全仓无 `/health`、`healthz`、readiness / liveness 实现 | 增加健康检查接口，覆盖进程、MySQL、Redis、S3 依赖，供容器与负载均衡探活 |

### P1：能力补强

| 缺口 | 现状与依据 | 建议 |
| --- | --- | --- |
| 短信通道 | 全仓无短信实现，验证码仅图形一种，忘记密码只有邮件 | 抽象通知通道接口，先接短信服务商，再复用验证码 / 忘记密码流程 |
| 配置热更新 | Nacos 模块仅在启动时 `load()` 一次，无 `addListener` 等变更监听 | 增加配置监听与运行时刷新；明确哪些配置支持热更新 |
| 数据备份与恢复 | 无数据库备份 / 恢复脚本或调度任务 | 提供备份脚本与定时任务，恢复流程写入部署文档 |

### P2：按需扩展

| 缺口 | 现状与依据 | 建议 |
| --- | --- | --- |
| 代码生成器 | 新增模块需手写 entity → DTO → API → 页面四层 | 基于现有 DTO 单一数据源约定生成四层骨架 |
| 文件在线预览 | 文件管理页“预览”为签名地址新标签页打开，无 PDF / Office 内置预览 | 前端引入预览组件，或后端增加转换服务 |
| 安全增强 | 无 MFA / TOTP、OAuth2 / SSO；在线用户可强制下线，但无登录设备 / IP 白名单 | 按合规要求选择接入，优先 MFA 与异常登录提醒 |
| 消息渠道 | 仅邮件与站内信，无短信、企业微信、钉钉、飞书通道 | 与短信通道共用通知抽象 |
| 实时通信 | 无 `@nestjs/websockets` / Gateway，通知公告仅 SSE 推变更信号 | 需要双向通信时再引入 WebSocket |
| 多租户 | 无 tenant 相关代码与数据隔离 | 涉及实体、数据权限、缓存键的全局改造，需单独立项 |
| 国际化 | 无 vue-i18n / 服务端多语言 | 有出海需求时再引入 |
| 工作流 | 无流程引擎与审批模块 | 是否需要取决于模板定位 |
| 部署清单 | 仅有 `Dockerfile` 与仅含基础设施的 `docker-compose.yml` | 需要 Kubernetes 时补充 Deployment / Service / Ingress / Helm |
| 错误上报 | 仅写自建 OpenObserve，无 Sentry 等第三方通道与告警 | 按运维体系选择接入 |

## 建议实施顺序

1. **测试 + CI + 提交守卫**：`lint` / `typecheck` / `build` 已就绪，接入成本最低、收益最大。
2. **健康检查**：部署生产环境前的必备项。
3. **短信通道**：与现有邮件 / 验证码体系对齐，替换成本可控。
4. **Nacos 配置监听**：让配置中心支持不重启生效。
5. **代码生成器**：减少后续业务模块的重复四层代码。

## 证据索引

- 健康检查目录为空：`server/apis/health/`
- Nacos 仅启动加载：`nestjs-modules/nacos/nacos.config.service.ts`
- 文件预览：`web/views/biz/system/storage/index.vue`
- 定时任务实现：`server/apis/monitor/job/`、`server/modules/queues/job.scheduler.ts`
- 定时任务前端：`web/views/biz/monitor/job/`、`web/views/biz/monitor/job-log/`
