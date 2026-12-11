# 审批管理开发方案

> 目标：在当前模板中补齐「审批管理」能力（模板配置 → 发起 → 待办审批 → 归档），
> 并与既有 RBAC 权限、DTO 单一数据源、BullMQ、邮件、SSE、文件存储等模块保持一致。
>
> 本文既是设计说明，也是实施清单；代码位置均按现有目录约定给出。

## 1. 范围与边界

### 1.1 本方案包含

| 能力 | 说明 |
| --- | --- |
| 审批模板 | 定义表单字段（schema 驱动）、审批节点链、每节点审批人策略 |
| 发起审批 | 选择模板 → 填写动态表单 → 提交生成实例与首个待办任务 |
| 审批流转 | 串行节点依次推进；同意、驳回、撤回；完整流转日志 |
| 待办与归档 | 我的申请、待我审批、我审批的、抄送我的四个列表 |
| 权限与菜单 | 新增菜单、按钮权限点，走现有 `PermissionEnum` + `sys_menu` 机制 |
| 数据权限 | 用户只能看到与自己相关的实例；模板管理需管理权限 |

### 1.2 明确不做（避免范围蔓延）

- **不自研 BPMN / 不引入第三方流程引擎**（如 flowable、camunda）。本模板定位是「中小后台的审批」，节点链 + 会签足够；复杂流程（网关、子流程、边界事件）留待后续单独立项，届时可通过适配层替换引擎。
- 不做流程设计器画布。节点以「有序列表」配置，P0 为串行，P1 增加会签与并行。
- 不做跨系统集成审批（外部审批单同步）。
- 不合并现有「通知公告」模型为一个通用消息中心；审批通知单独实现（见 §9），避免破坏公告未读数逻辑。

## 2. 复用的现有机制

| 现有能力 | 复用方式 |
| --- | --- |
| `BaseEntity`（`db/entities/base.entity.ts`） | 新实体一律继承，复用 UUID v7 主键与审计字段 |
| `PermissionEnum` + `sys_menu` | 菜单/按钮权限点统一在此声明，种子写入 `db/seeders/sys-menu.seeder.ts` |
| DTO 单一数据源 | 请求 DTO 放 `shared/dtos/for-api`，列表响应放 `shared/dtos/for-db`，一处声明供校验 / OpenAPI / 前端类型 / 表单规则 |
| `ContextService` | 当前用户、数据权限过滤（`getUserDataScopeFilter`） |
| 队列（`server/modules/queues`） | P1 的超时提醒复用 BullMQ Job Scheduler（同 `log-retention.scheduler.ts` 的写法） |
| 邮件（`server/modules/mail`） | P1 审批通知邮件，沿用 `FileTemplateEngine` 模板 + 队列异步发送 |
| SSE（`server/apis/system/notice/notice-stream.service.ts`） | P1 待办数变更推送，复制其「Redis Pub/Sub + 心跳」模式 |
| 文件存储（`sys_storage_file` + `@nestjs/storage`） | 表单附件字段只存文件 ID，不重复上传逻辑 |

## 3. 领域模型

### 3.1 术语

| 术语 | 含义 |
| --- | --- |
| 模板 Template | 一类审批的定义：表单结构 + 节点链 |
| 节点 Node | 模板中的一步，包含审批人策略与会签模式 |
| 实例 Instance | 一次具体的审批单，保存模板快照与表单数据 |
| 任务 Task | 实例在某个节点上派给某人的待办，是审批动作的最小单位 |
| 日志 Log | 流转审计记录（提交 / 同意 / 驳回 / 撤回 / 转交 / 抄送） |
| 抄送 CC | 只读关注者，可查看进度但不产生任务 |

### 3.2 数据表

表名统一 `sys_approval_*`，与现有 `sys_*` 命名保持一致（当前仓库没有 `biz_` 前缀）。

**`sys_approval_template`（模板）**

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `template_key` | varchar(64) 唯一 | 供代码内发起引用的稳定标识 |
| `template_name` | varchar(64) | 展示名 |
| `category` | varchar(32) | 分类，走字典 `approval_category` |
| `icon` | varchar(64) nullable | 发起页图标（Iconify 名） |
| `form_schema` | json | 表单字段定义（见 §3.3） |
| `version` | int | 每次修改节点/表单 +1，实例保存快照 |
| `status` | tinyint / enum | 0 停用，1 启用 |
| `remark` | varchar(255) nullable | |
| `is_delete` | enum | 软删除，同现有实体 |

**`sys_approval_template_node`（节点）**

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `template_id` | varchar(36) | 索引 |
| `node_order` | int | 从 1 递增，唯一约束 `(template_id, node_order)` |
| `node_name` | varchar(64) | 如「部门主管审批」 |
| `approver_type` | enum | `USER` / `ROLE` / `DEPT_LEADER` / `SELF_SELECT` |
| `approver_values` | json | `USER` 存用户 ID 数组，`ROLE` 存角色 ID 数组 |
| `multi_mode` | enum | `ANY` 或签 / `ALL` 会签（P0 仅 `ANY`） |
| `allow_transfer` | enum | 是否允许转交（P1） |

**`sys_approval_instance`（实例）**

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `template_id` | varchar(36) | |
| `template_snapshot` | json | 提交时的模板 + 节点快照，模板后续修改不影响在途单据 |
| `title` | varchar(128) | 默认「模板名 - 发起人 - yyyy-MM-dd」，可在表单内覆盖 |
| `form_data` | json | 表单值 |
| `applicant_id` / `applicant_dept_id` | varchar(36) | 发起人与所属部门，用于数据权限与「主管审批」解析 |
| `status` | enum | `PENDING` / `APPROVED` / `REJECTED` / `CANCELED` |
| `current_node_order` | int | 当前节点序号，结束时可空 |
| `submitted_at` / `finished_at` | datetime | |
| `is_delete` | enum | 软删除 |

索引：`(applicant_id, status)`、`(status, current_node_order)`、`(template_id)`。

**`sys_approval_task`（任务）**

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `instance_id` | varchar(36) | 索引 |
| `node_order` / `node_name` | int / varchar(64) | 节点快照 |
| `approver_id` | varchar(36) | 审批人 |
| `status` | enum | `PENDING` / `APPROVED` / `REJECTED` / `SKIPPED` / `CANCELED` |
| `comment` | varchar(500) nullable | 审批意见 |
| `acted_at` | datetime nullable | |
| `from_task_id` | varchar(36) nullable | 转交来源（P1） |

索引：`(approver_id, status)`（待办查询）、`(instance_id, node_order)`。

**`sys_approval_log`（流转日志）**

`instance_id`、`task_id`、`operator_id`、`action`（`SUBMIT` / `APPROVE` / `REJECT` / `CANCEL` / `TRANSFER` / `CC`）、`detail` json、`created_at`；索引 `(instance_id, created_at)`。

**`sys_approval_cc`（抄送，P1）**

`instance_id`、`user_id`、`is_read`、`read_at`；唯一索引 `(instance_id, user_id)`。

### 3.3 表单 schema

`form_schema` 为字段数组，P0 只支持 6 种控件，前端用 Element Plus 动态渲染，服务端据此二次校验：

```json
[
  { "key": "reason", "label": "事由", "type": "textarea", "required": true, "max": 500 },
  { "key": "days", "label": "天数", "type": "number", "required": true, "min": 0.5, "max": 30 },
  { "key": "beginAt", "label": "开始时间", "type": "date", "required": true },
  { "key": "type", "label": "类型", "type": "select", "options": [{ "label": "事假", "value": "personal" }] },
  { "key": "attachments", "label": "附件", "type": "upload", "max": 5 }
]
```

- `upload` 字段的值为 `sys_storage_file.id` 数组，复用现有上传与签名地址能力。
- 校验规则进 `shared/dtos/for-api/approval-instance.dto.ts` 的自定义校验器（遍历 schema 生成 `ValidationError`），保证「同一份 schema 前后端共用」。

## 4. 状态机

```mermaid
stateDiagram-v2
  [*] --> PENDING: 提交（生成首个任务）
  PENDING --> APPROVED: 末节点通过
  PENDING --> REJECTED: 任一节点驳回
  PENDING --> CANCELED: 发起人撤回
  APPROVED --> [*]
  REJECTED --> [*]
  CANCELED --> [*]
```

任务状态：

```mermaid
stateDiagram-v2
  [*] --> PENDING
  PENDING --> APPROVED: 同意
  PENDING --> REJECTED: 驳回
  PENDING --> SKIPPED: 会签时其他人已通过
  PENDING --> CANCELED: 实例被撤回
```

流转规则（P0）：

1. 提交：校验模板启用 + 表单 schema 校验 → 生成实例（快照）+ 解析第 1 节点审批人 → 为每人建 `PENDING` 任务。
2. 同意：任务置 `APPROVED` 并记录意见、时间；若当前节点任务全部 `APPROVED` → 推进到下一节点；无下一节点 → 实例 `APPROVED`。
3. 驳回：任务置 `REJECTED`，实例直接结束（`REJECTED`），其余 `PENDING` 任务置 `CANCELED`。
4. 撤回：仅 `PENDING` 且当前节点任务均未处理、且操作人是发起人 → 实例 `CANCELED`。
5. 每次动作写一条 `sys_approval_log`。

## 5. 审批人解析

| `approver_type` | 解析规则 | 备注 |
| --- | --- | --- |
| `USER` | 直接取 `approver_values` 中的用户 ID | 账号需启用 |
| `ROLE` | 查 `rel_user_role` 取该角色下全部用户 | 多人为或签 |
| `DEPT_LEADER` | 取实例 `applicant_dept_id` 对应部门的负责人 | 部门无负责人时报错，提示配置部门负责人 |
| `SELF_SELECT` | 发起时由表单/弹窗指定（P2） | 需要额外入参 `nodeApprovers` |

- 解析结果为空时**拒绝提交**并返回明确提示，而不是生成无人可审的实例。
- 审批人与发起人相同时（自批），P0 默认允许（常见于主管自己请假），但写日志标注；后续可通过模板开关限制。

## 6. 接口设计

统一挂在 `/api/approval` 下（`apis.module.ts` 的 `RouterModule` 注册）。

### 6.1 模板管理（需管理权限）

| 方法 | 路径 | 权限点 |
| --- | --- | --- |
| POST | `/template/findPage` | `APPROVAL_TEMPLATE_FIND_PAGE` |
| GET | `/template/findList` | `APPROVAL_TEMPLATE_FIND_PAGE` |
| GET | `/template/:id` | `APPROVAL_TEMPLATE_FIND_PAGE` |
| POST | `/template/create` | `APPROVAL_TEMPLATE_CREATE` |
| POST | `/template/update` | `APPROVAL_TEMPLATE_UPDATE` |
| DELETE | `/template/remove` | `APPROVAL_TEMPLATE_REMOVE` |
| PATCH | `/template/:id/toggleAvailable` | `APPROVAL_TEMPLATE_UPDATE` |

### 6.2 实例与任务（登录即可，按数据归属过滤）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/instance/availableTemplate` | 发起页可选模板（启用中的） |
| POST | `/instance/submit` | 发起：`{ templateId, formData, title?, ccUserIds? }` |
| POST | `/instance/mine/findPage` | 我的申请 |
| POST | `/instance/todo/findPage` | 待我审批 |
| POST | `/instance/done/findPage` | 我审批的 |
| POST | `/instance/cc/findPage` | 抄送我的（P1） |
| GET | `/instance/:id` | 详情：表单、节点进度、日志、当前任务 |
| GET | `/instance/todo/count` | 待办数量（顶部铃铛 / 定时刷新） |
| POST | `/instance/:id/cancel` | 撤回 |
| POST | `/task/:id/approve` | 同意，`{ comment? }` |
| POST | `/task/:id/reject` | 驳回，`{ comment }` 必填 |
| POST | `/task/:id/transfer` | 转交（P1） |

响应结构沿用现有约定：列表 `{ data, page, pageSize, total }`；详情返回聚合对象（实例 + 表单 + 节点进度数组 + 日志数组）。

### 6.3 DTO 与前端契约

```
shared/dtos/for-api/approval-template.dto.ts   // 模板请求 / 模板详情响应
shared/dtos/for-api/approval-instance.dto.ts   // 发起、分页查询、详情响应
shared/dtos/for-api/approval-task.dto.ts       // 审批动作请求、待办项
shared/dtos/for-db/approval-template.dto.ts    // 列表行（与实体字段一致）
shared/dtos/for-db/approval-instance.dto.ts
```

生成方式不变：`pnpm gen:apis` 从 `/openapi-json` 生成 `web/apis`，前端 `Apis.Approval*.xxx()` 直接可用。

## 7. 后端代码结构

```
server/apis/approval/
├── index.ts                        # 聚合导出
├── approval.module.ts              # 引入模板 / 实例 / 任务三个子模块
├── template/
│   ├── template.controller.ts      # 模板 CRUD
│   ├── template.service.ts         # 模板 + 节点的事务化保存、版本号维护
│   ├── template.module.ts
│   └── index.ts
├── instance/
│   ├── instance.controller.ts      # 发起、撤回、四个列表、详情、待办计数
│   ├── instance.service.ts         # 查询聚合（含数据权限过滤）
│   ├── instance.module.ts
│   └── index.ts
├── task/
│   ├── task.controller.ts          # 同意 / 驳回 / 转交
│   ├── task.service.ts             # 审批动作（委托给引擎）
│   ├── task.module.ts
│   └── index.ts
└── approval.engine.ts              # 流转引擎：解析审批人、推进节点、写日志（核心）
```

关键实现要求：

- **事务**：一次审批动作内「任务状态 + 实例状态 + 日志」必须同事务；MikroORM 用 `em.transactional()`。
- **并发幂等**：审批前用条件更新 `UPDATE sys_approval_task SET status=?, acted_at=? WHERE id=? AND status='PENDING'`，影响行数为 0 时抛 409（`ConflictException`），避免双击 / 多端重复审批。
- **引擎可测**：`approval.engine.ts` 的节点推进逻辑保持纯函数风格（输入实例 + 节点链 + 动作 → 输出状态变更），便于后续补 Vitest 用例。
- **模板版本**：`template.service.update` 每次改动 `form_schema` 或节点时 `version + 1`；实例提交时把模板与节点（含审批人策略）写入 `template_snapshot`。

## 8. 前端设计

### 8.1 页面与路由

菜单由后端下发的菜单树动态生成，新增以下页面（`web/views/biz/approval/**`）：

| 页面 | 组件路径 | 形态 |
| --- | --- | --- |
| 我的申请 | `approval/instance` | `plus-page` 列表 + 「发起审批」按钮（抽屉选模板 → 动态表单） |
| 待我审批 | `approval/todo` | `plus-page` 列表，行内「同意 / 驳回」+ 详情抽屉 |
| 我审批的 | `approval/done` | `plus-page` 列表（只读 + 详情） |
| 审批模板 | `approval/template` | `plus-page` 列表 + 模板编辑抽屉（基本信息、表单字段设计、节点链配置） |

### 8.2 复用与新增组件

- 新增 `web/components/ApprovalForm/ApprovalForm.vue`：按 `form_schema` 渲染 Element Plus 表单，复用 `validatorFormRules` 的思路做前端校验；`upload` 字段接现有分片 / 直传。
- 新增 `web/components/ApprovalTimeline/ApprovalTimeline.vue`：实例详情的时间线（节点状态、审批人、意见、时间）。
- 列表与筛选沿用 `plus-page` + `PlusColumn` 约定；枚举标签用 `enum-plus`（`ApprovalStatusEnum.items`）直接作为 `options`。

### 8.3 交互要点

- 待办列表首列显示「标题 + 模板分类角标」，操作列按任务状态动态禁用按钮。
- 详情抽屉展示：表单内容（只读）→ 节点进度 → 流转日志 → 底部审批操作（仅当前任务可操作）。
- 提交前二次确认；驳回必须填写意见（前端 + 服务端双重校验）。
- 列表刷新后同步顶部待办计数（P1 改为 SSE 推送）。

## 9. 通知

| 阶段 | 通道 | 做法 |
| --- | --- | --- |
| P0 | 页内 | `/instance/todo/count` 供顶栏铃铛显示数字，进入待办页即刷新 |
| P1 | SSE | 新增 `approval-stream.service.ts`，复制 `notice-stream.service.ts` 的 Redis Pub/Sub + 心跳实现，频道 `nitro_template:approval:stream`，事件 `task-created` / `instance-finished` |
| P1 | 邮件 | 复用 `MailModule`，新增 `approval-task.html` 模板（待办提醒）与 `approval-result.html`（结果通知），通过 `mail` 队列异步发送 |
| P2 | 超时提醒 | 复用 BullMQ Job Scheduler（参考 `log-retention.scheduler.ts`）：每 10 分钟扫描超期未处理的 `PENDING` 任务并提醒 |

## 10. 权限点与菜单

`shared/enums/permission.ts` 新增（`PermissionEnum`）：

```
APPROVAL                    审批管理（目录）
APPROVAL_INSTANCE           我的申请
APPROVAL_INSTANCE_FIND_PAGE
APPROVAL_INSTANCE_SUBMIT
APPROVAL_INSTANCE_CANCEL
APPROVAL_TODO               待我审批
APPROVAL_TODO_FIND_PAGE
APPROVAL_TASK_APPROVE
APPROVAL_TASK_REJECT
APPROVAL_TASK_TRANSFER      （P1）
APPROVAL_DONE               我审批的
APPROVAL_DONE_FIND_PAGE
APPROVAL_CC                 抄送我的（P1）
APPROVAL_CC_FIND_PAGE
APPROVAL_TEMPLATE           审批模板（管理端）
APPROVAL_TEMPLATE_FIND_PAGE
APPROVAL_TEMPLATE_CREATE
APPROVAL_TEMPLATE_UPDATE
APPROVAL_TEMPLATE_REMOVE
```

`db/seeders/sys-menu.seeder.ts` 增加「审批管理」目录及其菜单 / 按钮，`orderNum` 排在「系统管理」之前（业务模块优先）。

> **已有环境注意**：现有 seeder 不是幂等的（直接 `em.create`，没有清理逻辑），在已有数据的环境重跑 `pnpm db:seed` 会产生重复菜单。因此本次变更需要**单独一条数据迁移**：
> - `db/migrations/Migration<时间戳>-approval-menu.ts`：建表 + 以 `menu_key` 判重插入菜单与按钮；`down()` 按 `menu_key` 删除。
> - 全新环境仍走 `db/init` + `db/seed` 全量初始化（seeder 同步更新，保证两条路径结果一致）。

默认授权：`sys.role.admin` 授予全部审批权限点；`sys.role.user` 授予「我的申请 / 待我审批 / 我审批的」的查看与提交、审批动作，不含模板管理。

## 11. 实施计划

### P0：最小可用闭环

1. 枚举：`shared/enums/approval.ts`（`ApprovalStatusEnum` / `ApprovalTaskStatusEnum` / `ApprovalApproverTypeEnum` / `ApprovalNodeMultiModeEnum` / `ApprovalActionEnum`）+ `index.ts` 导出。
2. 实体：`sys-approval-template`、`sys-approval-template-node`、`sys-approval-instance`、`sys-approval-task`、`sys-approval-log`（5 个实体 + `db/entities/index.ts`）。
3. 迁移：建表 + 菜单/权限数据补丁。
4. DTO：`for-api` / `for-db` 各两份（模板、实例/任务）。
5. 引擎与接口：`approval.engine.ts`、`template / instance / task` 三组 controller+service+module，注册到 `apis.module.ts`。
6. 权限点 + 菜单种子 + 角色默认授权。
7. 前端：模板列表与编辑抽屉、发起抽屉（动态表单）、我的申请 / 待我审批 / 我审批的、详情抽屉（时间线 + 审批操作）。
8. 校验：`pnpm lint`、`pnpm typecheck`、`pnpm build:web`、`pnpm build:server`，并在容器内走一遍完整链路。

**验收口径（P0）**

- 发起「请假」→ 部门主管待办出现 → 同意 → 实例变「已通过」，日志含两条记录。
- 驳回必须填意见；驳回后实例结束，未处理任务置 `CANCELED`。
- 撤回仅对「无人处理」的待办生效；已有人审批后撤回返回业务错误。
- 同一任务并发提交两次审批，仅一次成功，另一次 409。
- 停用模板后不可发起，在途实例不受影响。
- 非相关用户（既非发起人、非审批人）访问详情返回 403。
- 前端菜单与按钮按角色正确显隐。

### P1：体验与通知

抄送、转交、会签（`ALL`）与 `SKIPPED`、SSE 待办推送 + 顶栏角标、邮件通知、列表导出。

### P2：流程增强

条件分支（按表单字段值跳过/追加节点）、`SELF_SELECT` 自选审批人、加签、驳回后重新提交、「审批效率」统计页、超时自动提醒。

## 12. 风险与取舍

| 风险 | 说明 | 应对 |
| --- | --- | --- |
| 动态表单复杂度 | schema 驱动的表单越通用越难维护 | P0 只支持 6 种控件，字段校验规则集中在 service 端二次校验 |
| 模板变更影响在途单据 | 审批人策略被改后，旧实例行为漂移 | 实例保存 `template_snapshot`，流转只读快照 |
| 会签推进竞态 | 多人同时同意可能重复推进节点 | 事务 + 任务条件更新，推进动作以实例状态为幂等条件 |
| 菜单数据双轨 | seeder（新环境）与 migration（老环境）需保持一致 | 两端使用同一份 `PermissionEnum` 常量，迁移中按 `menu_key` 判重 |
| 与通知公告混淆 | 审批通知若复用 `sys_notice` 会污染未读数语义 | 审批通知独立通道（SSE 频道 + 邮件），不动公告模型 |

## 13. 后续可扩展点

- 把流转引擎抽成 `server/modules/workflow`（与接口解耦），为多业务线共用。
- 表单 schema 升级为「字段联动 / 显隐规则」，复用前端 `plus-pro-components` 的 `fieldProps` 能力。
- 审批数据接入 OpenObserve 指标（发起量、平均审批时长、驳回率），复用现有遥测链路。
