# 审批管理开发方案（v2：接入 @nestjs/workflows）

> **版本说明**
> - v1（自研状态机推进）：[approval-plan-v1.md](approval-plan-v1.md)，保留作为对照。
> - v2（本文）：审批编排交给官方 `@nestjs/workflows`（持久化工作流），业务数据仍落自有表，
>   不再手写「节点推进 + 并发幂等 + 超时扫描」逻辑。
>
> 版本核对（`@nestjs/workflows@1.0.0`）：peer 要求 `@nestjs/common|core ^11 || ^12`（本项目 12 ✓）、
> `rxjs ^7`（7.8 ✓）、`reflect-metadata ^0.2`（✓）、`@nestjs/cqrs` 为 **可选** peer（不使用 CQRS 集成无需安装）；
> 包为 ESM-only（服务端已用 Vite 内联依赖 ✓）；`engines.node >= 20.19`（Node 24 ✓）。

## 1. 为什么换成工作流库

审批的本质是「长期运行的流程」：提交后等人工动作（可能几小时到几天）、可能超时提醒、可能被撤回、服务重启不能丢单、多实例部署不能重复推进。v1 用自研状态机 + 定时扫描表来模拟这些，问题在于：

| v1 的自研点 | 风险 | v2 的做法 |
| --- | --- | --- |
| 节点推进用事务 + 条件更新保证幂等 | 逻辑散落在 service，易漏 | 编排收敛到 `run()`，推进即 `ctx.step()`，库负责日志与重放 |
| 超时提醒要写 BullMQ 调度器 + 扫描 `PENDING` 任务表 | 多一份调度代码与表扫描 | `ctx.waitForAny({ decision, reminder: ctx.timer('24h') })` |
| 进程重启后「在途实例」只靠 DB 状态复原 | 推进中的中间态可能不一致 | journal 重放：重启后从上次成功的 step 继续 |
| 多实例并发推进同一实例 | 靠行锁 + 状态机约束 | 库内置 lease / claim，实例同一时刻只被一个 worker 执行 |
| 撤回要手工把剩余任务置 CANCELED | 容易漏 | `WorkflowClient.cancel()` + `compensate` 补偿副作用 |

代价是引入一条新约束：`run()` 必须**确定性可重放**（见 §2.3），以及多一套 `nest_workflows_*` 表（由库自己迁移）。

## 2. `@nestjs/workflows` 关键能力与本项目的用法

### 2.1 用到的 API

| API | 用途 |
| --- | --- |
| `WorkflowsModule.forRootAsync()` | 全局注册；配置 `worker`（并发、轮询间隔、lease）、`retry`、`journal` 上限 |
| `MySqlWorkflowStore`（`@nestjs/workflows/mysql`） | 存储实例/journal/等待中的 signal/定时器；通过**自写 `fromMikroOrm()` 执行器**复用项目现有 MikroORM 连接与事务 |
| `WorkflowStorage.registerSource()` | 由 `MySqlWorkflowStore` 在构造时自行注册，**模块配置里没有 store 字段** |
| `@Workflow('approval-instance')` + `run(ctx, input)` | 审批实例的编排主体 |
| `ctx.step(name, fn, options)` | 唯一的副作用入口；结果写入 journal，重放时不再执行 |
| `ctx.waitForSignal()` / `ctx.signalWait()` | 等待人工审批动作 |
| `ctx.timer()` / `ctx.waitForAny()` | 超时提醒、以及「提醒后继续等待」的循环 |
| `ctx.setStatus()` | 写当前节点，外部用 `WorkflowClient.getStatus()` 读进度 |
| `ctx.now()` / `ctx.uuid()` | 可重放的时钟与随机数（代替 `Date.now()` / `randomUUID()`） |
| `WorkflowClient.start/signal/cancel/getStatus/list` | 服务层与 HTTP 端点调用 |
| `WorkflowSignal` 常量 | 同一份声明供「发送方」与「等待方」共用，避免名字拼错 |
| `@nestjs/workflows/testing` + `ManualWorkflowClock` | 单测里推进流程，不依赖真实轮询 |

### 2.2 职责划分（重要）

**业务表是事实来源，journal 是编排状态。** 具体分工：

| 动作 | 写业务表（MikroORM） | 调工作流 |
| --- | --- | --- |
| 发起 | 事务写实例 + 第 1 节点任务 + 日志 | **同一事务**内 `client.start(..., { id: instanceId, transaction })` |
| 同意 / 驳回 | 事务写任务状态、意见、日志 | **同一事务**内 `client.signal(approvalDecision, payload, { key, id: taskId, transaction })` |
| 撤回 | 事务写实例 `CANCELED` + 未处理任务 `CANCELED` + 日志 | commit 后 `client.cancel(instanceId, reason)`（`cancel` 没有 `transaction` 参数） |
| 节点推进 | **只由工作流的 `apply-decision` step 写** | `ctx.step()` 内完成 |

`start` / `signal` 都在业务事务内调用（`transaction` 传 MikroORM 的事务 EM，见 §4.3），所以「业务写入」和「工作流启动 / 唤醒」要么一起成功、要么一起回滚，不存在「单子建了但工作流没起来」的中间态。工作流实例与信号随事务提交后才对 worker 可见。

HTTP 响应时业务状态已经一致（前端立即看到结果），工作流只负责「下一步是什么」。推进步骤以 `(instance.status, instance.current_node_order)` 作为幂等条件，重复执行无副作用。

### 2.3 必须遵守的约束

1. **确定性重放**：`run()` 里不允许直接用 `Date.now()`、`Math.random()`、`crypto.randomUUID()`，改用 `ctx.now()` / `ctx.random()` / `ctx.uuid()`；并行分支里不要调用这些助手（调用顺序影响重放）。
2. **步骤名是合同**：`ctx.step('apply-decision')` 的名字一旦有在途实例就不能改（改名等价于换了新步骤）。统一放在 `approval.steps.ts` 常量里，代码评审时重点看。
3. **副作用只放在 step 内**：写库、发邮件、推送 SSE 都必须在 `ctx.step()` 里，且尽量幂等（`ctx.step` 的 `idempotencyKey` 形如 `instanceId:stepName`，可作业务唯一键）。
4. **journal 走 JSON**：step 返回值会被序列化，`Date` 会变字符串、`Map`/`Set` 会丢、class 实例方法会消失。step 只返回朴素对象（DTO 实体字段）。
5. **journal 体积**：默认 1000 条 / 1MB 警告、1 万条 / 10MB 失败。审批一般 5~10 个节点、每次唤醒几条 journal，远低于阈值；但**超时轮询不要用 `ctx.sleep()` 死循环**，用 `waitForAny` 的 timer 条件即可，避免 journal 线性增长。

## 3. 数据模型

沿用 v1 的 5 张业务表（模板 / 节点 / 实例 / 任务 / 日志），新增两列：

| 表 | 变更 | 说明 |
| --- | --- | --- |
| `sys_approval_instance` | `+ workflow_id varchar(255) unique` | 等于实例 id，便于按工作流反查与排障 |
| `sys_approval_instance` | `+ workflow_status varchar(32) nullable` | 冗余 `WorkflowClient.getStatus().status`（`running` / `completed` / `failed` / `cancelled`），列表排障用，非必填 |

其余字段、索引与 v1 一致（见 [v1 §3](approval-plan-v1.md#3-领域模型)）。**表单 schema 已替换为 form-create 规则**（后于本方案落地）：v1 的 6 种自研控件类型废弃，`form_schema` 直接存 `@form-create/designer` 设计器产出的规则数组，发起时用 `<form-create>` 渲染，服务端按规则的 `type` / `validate` / `props` / `options` 兜底校验。工作流自身的表由库管理：

```
nest_workflows_instances / _journal / _waits / _signals / _schedules
```

- 前缀通过 `schema` 选项配置，建议 `nest_workflows`（默认值），**不要**与 `sys_` 业务表混用前缀。
- 这些表**不进** MikroORM 迁移，由库负责（开发环境启动自动迁移，生产环境见 §9）。

## 4. 工作流编排

### 4.1 信号与步骤常量

```ts
// server/apis/approval/approval.signals.ts
import { WorkflowSignal } from '@nestjs/workflows'

/** 一次审批动作：同意 / 驳回 */
export interface ApprovalDecisionPayload {
  instanceId: string
  nodeOrder: number
  taskId: string
  action: 'APPROVED' | 'REJECTED'
  operatorId: string
  comment?: string
}

/** 同一个常量供端点发送与工作流等待，名字无法拼错 */
export const approvalDecision = new WorkflowSignal<ApprovalDecisionPayload>('approval.decision')
```

```ts
// server/apis/approval/approval.steps.ts
export const APPROVAL_STEPS = {
  loadInstance: 'load-instance',
  waitDecision: 'wait-decision',
  applyDecision: 'apply-decision',
  notifyReminder: 'notify-reminder',
} as const

/** 循环里的步骤 / 等待名：轮次不同名字不同，重放时按顺序对上 */
export function roundStepName(step: string, round: number): string {
  return `${step}:${round}`
}
```

步骤名是流程合同（有在途实例后不可改名）；另外**一次 run 内每个名字只能出现一次**，`run()` 里的循环必须用 `roundStepName()` 拼上轮次，否则库会抛 `WorkflowDefinitionError`。

### 4.2 工作流主体

```ts
// server/apis/approval/approval.workflow.ts
import type { Duration, WorkflowContext } from '@nestjs/workflows'
import { Injectable } from '@nestjs/common'
import { Workflow } from '@nestjs/workflows'

/** 超时提醒间隔：等待审批超过该时长即提醒一次，然后继续等待 */
const REMINDER_INTERVAL: Duration = '24h'

@Workflow('approval-instance')
@Injectable()
export class ApprovalInstanceWorkflow {
  constructor(
    private readonly instanceService: ApprovalInstanceService,
    private readonly notifier: ApprovalNotifier,
  ) {}

  async run(ctx: WorkflowContext, input: { instanceId: string }): Promise<void> {
    let current = await ctx.step(APPROVAL_STEPS.loadInstance, () =>
      this.instanceService.loadWorkflowState(input.instanceId))

    let round = 0

    while (current) {
      const state: IApprovalWorkflowState = current

      ctx.setStatus({
        nodeOrder: state.nodeOrder,
        nodeName: state.nodeName,
      })

      const outcome = await ctx.waitForAny(roundStepName(APPROVAL_STEPS.waitDecision, round), {
        decision: ctx.signalWait(approvalDecision, {
          key: approvalDecisionKey(state.instanceId, state.nodeOrder),
        }),
        reminder: ctx.timer(REMINDER_INTERVAL),
      })

      if (outcome.key === 'reminder') {
        // 只提醒，不改状态；下一轮继续等待同一节点
        await ctx.step(roundStepName(APPROVAL_STEPS.notifyReminder, round), () =>
          this.notifier.remindPending(state), { retry: 2 })
      }
      else {
        current = await ctx.step(roundStepName(APPROVAL_STEPS.applyDecision, round), () =>
          this.instanceService.applyDecision(state, outcome.value))
      }

      round += 1
    }
  }
}
```

要点：

- `waitForAny` 的两条分支分别对应「有人审批」和「超时提醒」，无需额外调度器；
- 等待与发送共用 `approvalDecisionKey(instanceId, nodeOrder)`：不同节点互不串信号；
- 重复的 signal 无害：`applyDecision` 以 `(status, current_node_order)` 判断是否已推进，重复调用返回当前状态；
- 会签节点在其他人还没表态时 `applyDecision` 返回**同一状态**，循环回到同一节点继续等待；
- 撤回时 `client.cancel()` 会中断 `waitForAny`，工作流以 `cancelled` 结束（补偿逻辑见 §4.4）。

### 4.3 服务层约定：业务写入与工作流同事务

```ts
// 发起（HTTP 端点，方法上标注 @Transactional()）
const instance = await this.instanceService.createAndSubmit(dto) // 实例 + 首节点任务 + 日志

await this.client.start(ApprovalInstanceWorkflow, { instanceId: instance.id }, {
  id: instance.id, // 用实例 id 作为 workflowId：同 id 重复 start 会复用已有实例，天然幂等
  transaction: this.transactionHost.tx, // 与上面的写入同一事务，commit 后 worker 才可见
})

// 同意 / 驳回（HTTP 端点，方法上标注 @Transactional()）
const task = await this.taskService.decide(taskId, 'APPROVED', comment) // 任务 + 日志

await this.client.signal(approvalDecision, payload, {
  key: `${task.instanceId}:${task.nodeOrder}`, // 只有等待该节点的 wait 会收到
  id: taskId, // signal 去重 id：重试 / 重复点击不会产生第二个决策
  transaction: this.transactionHost.tx, // 任务状态与信号同一事务
})

// 撤回（cancel 没有 transaction 参数）
await this.instanceService.cancel(instanceId) // 事务：实例 + 未处理任务 + 日志
await this.client.cancel(instanceId, '发起人撤回')
```

- `transaction` 传什么：项目已用 `@nestjs-cls/transactional` + [`TransactionalAdapterMikroOrm`](../server/customs/transactional-adapter-mikro-orm.ts)，`this.transactionHost.tx` 就是事务内的 fork `EntityManager`；`fromMikroOrm()` 的 `wrapTransaction()` 从中取 `getTransactionContext()`。因此这几个方法必须真的在 `@Transactional()` 内执行，否则直接抛 `ERR_SQL_NOT_A_TRANSACTION`，不会静默降级成无事务写入。
- 事务要短：带 `transaction` 的 signal 会锁住工作流实例行直到事务结束，事务里不要发邮件 / 调外部接口；通知类副作用放在工作流的 step 里（§4.4）。
- `client.start()` 用 `{ id: instance.id }`：同 id 重复启动返回已存在的实例而不是新建，配合业务侧「实例 id 唯一」即可保证一个审批单只有一条工作流；带 `transaction` 时依赖 store 的 `createInTransaction()`（`MySqlWorkflowStore` 已实现）。
- `client.signal()` 带 `id: taskId`：同一任务重复发送被库去重（返回 `created: false`），这是防双击的第二道闸；第一道闸仍是 `taskService.decide` 里 `WHERE id=? AND status='PENDING'` 的条件更新。
- `cancel` 没有 `transaction` 参数：业务事务提交后再中断工作流。若这一步失败，业务侧实例与任务已是 `CANCELED`（无人能再审批），工作流仍停在 `waitForAny`，重放 `client.cancel(instanceId)` 即可（幂等，保留首个 reason）—— 记入 §9 运维手册。
- 事务化之后，「库表异常导致信号丢失」的窗口基本消失；剩余故障是 worker 停摆与 `cancel` 未送达，用 `client.retry(instanceId)` / 重复 `cancel` 恢复。

### 4.4 补偿与撤回

审批的副作用主要是「已发出的通知」与「占用的附件」。撤回 / 异常结束时：

```ts
await ctx.step('notify-task', () => this.notifier.notifyTask(task), {
  compensate: async (result, c) => this.notifier.retract(result.noticeId, c.reason.message),
})
```

`ctx.commit(name)` 之后的步骤不再补偿（即「已归档」后不做回收）。P0 只对通知做补偿，附件清理交给现有孤儿清理任务。

## 5. 模块与配置接入

### 5.1 存储执行器：把 MikroORM 适配成 `SqlExecutor`

库没有 MikroORM 适配器（只有 `fromMysql2` / `fromDrizzle` / `fromKysely` / `fromPrisma` / `fromTypeOrm`），
但 store-kit 把 MikroORM 明确列为「需要自写执行器的客户端」，并提供了契约测试来验收实现。
自写带来的关键收益是**事务联动**：`client.start()` / `client.signal()` 可以带上 MikroORM 的事务对象，
让「写审批业务表」与「启动/唤醒工作流」在同一个事务里提交。

```ts
// server/modules/workflow/mikro-orm.executor.ts
import type { EntityManager, Transaction } from '@mikro-orm/mysql'
import type { SqlExecutor, SqlTransaction } from '@nestjs/workflows/mysql'

/** SQL 标准的四个隔离级别：其余字符串会被拼进 SQL，必须自己先拒绝 */
const ISOLATION_LEVELS: readonly string[] = [
  'read uncommitted',
  'read committed',
  'repeatable read',
  'serializable',
]

/** 非事务对象按 store-kit 契约抛 TypeError，并带上它识别的 code */
function notATransaction(): TypeError {
  return Object.assign(new TypeError('fromMikroOrm() 需要处于事务中的 MikroORM EntityManager'), {
    code: 'ERR_SQL_NOT_A_TRANSACTION',
  })
}

/** 取应用事务的上下文；全局 em、连接池、任意对象都没有，一律拒绝 */
function getTransactionContext(tx: unknown): Transaction {
  const ctx = (tx as EntityManager | undefined)?.getTransactionContext?.()

  if (!ctx)
    throw notATransaction()

  return ctx
}

/** 绑定在一条事务连接上的语句执行器，`native` 原样给出应用传入的事务 EM */
class MikroOrmTransaction implements SqlTransaction {
  readonly native: EntityManager

  constructor(
    private readonly em: EntityManager,
    private readonly ctx: Transaction,
  ) {
    this.native = em
  }

  async query<R extends object = Record<string, unknown>>(text: string, params: readonly unknown[] = []) {
    return await this.em.getConnection().execute(text, [...params], 'all', this.ctx) as R[]
  }

  async execute(text: string, params: readonly unknown[] = []) {
    const result = await this.em.getConnection().execute(text, [...params], 'run', this.ctx) as { affectedRows?: number }

    return {
      affectedRows: Number(result.affectedRows ?? 0),
    }
  }
}

/** 把 MikroORM 暴露成工作流库的 MySQL 执行器，传给 `MySqlWorkflowStore` 的 `executor` 选项 */
export function fromMikroOrm(em: EntityManager): SqlExecutor<'mysql'> {
  return {
    dialect: 'mysql',

    async query<R extends object = Record<string, unknown>>(text: string, params: readonly unknown[] = []) {
      return await em.getConnection().execute(text, [...params], 'all') as R[]
    },

    async execute(text, params = []) {
      const result = await em.getConnection().execute(text, [...params], 'run') as { affectedRows?: number }

      return {
        affectedRows: Number(result.affectedRows ?? 0),
      }
    },

    async transaction(work, options) {
      const { isolationLevel } = options ?? {}

      if (isolationLevel && !ISOLATION_LEVELS.includes(isolationLevel))
        throw new TypeError(`fromMikroOrm() 不支持的隔离级别：${isolationLevel}`)

      return await em.transactional(
        async trxEm => await work(new MikroOrmTransaction(trxEm, getTransactionContext(trxEm))),
        { isolationLevel },
      )
    },

    wrapTransaction(tx) {
      return new MikroOrmTransaction(tx as EntityManager, getTransactionContext(tx))
    },
  }
}
```

几个实现要点：

- 类型只从 `@nestjs/workflows/mysql` 取（它 re-export 了 `SqlExecutor` / `SqlTransaction`）；`@nestjs/store-kit` 是传递依赖，pnpm 下不能直接 import，只有契约测试需要它（devDependency）；
- `execute()` 的返回值只有 `affectedRows`（store 用它判断条件更新是否命中），不要额外返回 `insertId`；
- 占位符是 MySQL 的 `?`，与 `fromMysql2()` 行为一致；MikroORM 的连接池用 mysql2 默认 flags（含 `FOUND_ROWS`），满足 store「UPDATE 按匹配行数计数」的前提；
- 隔离级别自己先做白名单校验：`em.transactional()` 最终把字符串拼进 `SET TRANSACTION ISOLATION LEVEL`，传入非法值时报错类型也不符合契约（契约要求 `TypeError`）；
- `wrapTransaction()` 必须让 `native` 原样回传应用传入的对象（事务 EM），否则契约测试的 `native` 用例不过，store 也拿不到应用侧事务句柄；
- 单测用 `@nestjs/store-kit/testing` 的 `sqlExecutorContract()` 验收七个用例：语句与参数绑定、事务提交 / 回滚、隔离级别、`wrapTransaction()` 加入应用事务并拒绝池 / 库 / 全局 em、`native` 往返、事务独占连接、值类型往返。

### 5.2 基础设施模块

```ts
// server/modules/workflow/workflow.module.ts
@Global()
@Module({
  imports: [
    WorkflowsModule.forRootAsync({
      inject: [ConfigService],
      useClass: WorkflowModuleOptions, // worker / retry / journal 读 IConfig
    }),
  ],
  providers: [
    {
      provide: MySqlWorkflowStore,
      inject: [EntityManager, WorkflowStorage],
      useFactory: (em: EntityManager, storage: WorkflowStorage) =>
        new MySqlWorkflowStore(
          {
            executor: fromMikroOrm(em),
            schema: 'nest_workflows',
            // 开发期自动建表；生产改为 false，部署前单独执行 migrate 命令
            migrate: APP_ENV !== AppEnvEnum.PROD,
          },
          storage,
        ),
    },
  ],
})
export class WorkflowModule {}
```

- `WorkflowsModule` 默认全局注册，`WorkflowClient` 在业务模块里直接注入；`@Workflow()` 类作为**普通 provider** 放进业务模块即可（构造注入照常）；
- store 只能通过 provider 创建（`forRoot()` 没有 store 选项）：构造时 `storage.registerSource(this)`，`onModuleInit` 里检查 / 迁移自己的表，早于 worker 启动；
- 工作流表由库自己建（`nest_workflows_*`），**不进 MikroORM 实体与 `db/migrations`**，避免两套 schema 管理打架；
- `EntityManager` 由 `MikroOrmModule.forRootAsync` 全局提供（默认 scope，即 `orm.em`），这里的 `em` 只用于取连接与开事务，不参与实体读写，也不会污染 identity map；
- `worker.enabled` 支持「API 节点只发号、worker 节点执行」的部署形态：容器数 ≥2 时建议只让其中一个角色跑 worker，避免无谓轮询。

### 5.3 Nacos 配置

工作流自己的开关进 `workflow` 块；连接池走 MikroORM 现有配置（见下面的调整）：

```yaml
workflow:
  # 是否在本进程内运行工作流 worker
  workerEnabled: true
  # 单进程并发执行的实例数
  concurrency: 10
  # 轮询间隔
  pollInterval: 1s
```

同时在现有 `mikro-orm` 块把连接池调大（工作流轮询与审批事务会和业务查询共用同一个池）：

```yaml
mikro-orm:
  # …
  pool:
    min: 2
    max: 15
```

同步修改：`server/config/config.interface.ts`（`IConfig['workflow']`）、`server/config/runtime-config.ts`（`IRuntimeWorkflowConfig` + 必填校验）、`server/config/configuration.ts`、`resource/nacos/nitro-next-template-dev.yaml`、`-prod.yaml`（种子改完要重新 `pnpm nacos:seed` 才进配置中心）。该配置在模块初始化时消费，**不进热更白名单**。

隔离级别不用额外配置：应用事务沿用 MySQL 默认的 `REPEATABLE READ` 即可——store 找等待者用的是锁定读，不受快照影响；`start(..., { transaction })` 在 `REPEATABLE READ` 下按事务快照读信号水位，所以发起事务要保持短、不要先做大量读再 `start()`。store 自己的事务显式跑 `READ COMMITTED`，由执行器的 `transaction({ isolationLevel })` 透传给 `em.transactional()`。

## 6. 接口、DTO、前端

接口清单、DTO 文件、前端页面与 v1 完全一致（见 [v1 §6~§8](approval-plan-v1.md#6-接口设计)），仅两处补充：

1. `GET /api/approval/instance/:id` 的响应增加 `workflow: { status, nodeOrder }`（来自 `client.getStatus(id)`），排障时能看到编排层状态；
2. 新增运维接口 `POST /api/approval/instance/:id/retry`（仅管理端权限）：对 `failed` 的实例调用 `client.retry()`，用于信号丢失 / worker 异常后的恢复。

前端不感知工作流：待办、列表、详情依旧查业务表；待办角标仍用 `/instance/todo/count`。

## 7. 与现有能力的边界

| 现有能力 | v2 中的定位 |
| --- | --- |
| BullMQ（`server/modules/queues`） | 继续负责**定时业务任务**（日志清理、孤儿文件清理）与**邮件发送队列**；审批编排不再占用队列 |
| 邮件（`@nestjs/mail`） | 在 workflow 的 step 里投递到 `mail` 队列（保持异步与重试） |
| SSE（`notice-stream`） | 待办变更通知复用同一模式，新增 `approval` 频道；推送失败不影响流程 |
| 配置热更 | workflow 配置启动期消费，不进热更白名单 |
| 健康检查 | P1 增加 `workflow` 指示器：`WorkflowClient.list({ status: 'failed' })` 计数为 0 才 up，防止编排层静默停摆 |

## 8. 实施计划

### 8.0 前置 spike（必做）

在正式写业务前，先用最小例子验证五件事，任一不通过就回退 v1 方案：

1. 写好 `fromMikroOrm(em)` 后用 `sqlExecutorContract()`（`@nestjs/store-kit/testing` 的 MySQL 用例）跑通：值往返、事务提交 / 回滚、隔离级别、`wrapTransaction()` 对连接池 / MikroORM 实例抛 `ERR_SQL_NOT_A_TRANSACTION`；
2. `WorkflowsModule.forRoot({ worker: { enabled: false } })` + `MySqlWorkflowStore({ executor: fromMikroOrm(em) })` 能在本地 **MySQL 8.4**（`docker-compose.yml` 已升级到 `mysql:8.4`，实测 8.4.13）上自动建表并启动 —— 库声明的支持矩阵就是 8.4 LTS / 9.x，版本已对齐；
3. `client.start(..., { transaction })` → `waitForSignal` → 在 MikroORM 事务里 `client.signal(..., { transaction })` → 实例继续执行（含事务回滚后两者都不存在的验证）；
4. `client.cancel()` 能让等待中的实例结束；
5. `pnpm build:server` 后产物能正常启动（ESM 内联、`mysql2` 打包无外部依赖问题）。

### 8.1 P0：最小闭环

1. 依赖：`pnpm add @nestjs/workflows@1.0.0`；`pnpm add -D @nestjs/store-kit@0.1.3`（只给契约测试用，运行时经 `@nestjs/workflows/mysql` 取类型）。`mysql2` 由 MikroORM 现有依赖提供。
2. 配置：Nacos 新增 `workflow` 块 + `IConfig` 类型 + `configuration.ts` 映射 + 两份 yaml + seed 校验。
3. 基础设施：`server/modules/workflow/{workflow.module.ts,workflow.config.ts,mikro-orm.executor.ts}` + `mikro-orm.executor.spec.ts`（跑 `sqlExecutorContract()`），`AppModule` 引入。
4. 业务表：5 个实体（含 `workflow_id`、`workflow_status`）+ `db/migrations` 建表 + 菜单/权限数据补丁（按 `menu_key` 判重，原因见 v1 §10）。
5. 编排：`approval.signals.ts`、`approval.steps.ts`、`approval.workflow.ts`、`ApprovalNotifier`（P0 只写日志 + 可选邮件）。
6. 服务与接口：`template / instance / task` 三组 controller+service+module，注册到 `apis.module.ts`；`submit/decide/cancel` 按 §4.3 调用 `WorkflowClient`。
7. 前端：模板列表与编辑抽屉、发起抽屉（动态表单）、我的申请 / 待我审批 / 我审批的、详情抽屉（时间线 + 操作）。
8. 校验：`pnpm lint`、`pnpm typecheck`、`pnpm test`（执行器契约测试，需本地 MySQL）、`pnpm build:web`、`pnpm build:server`，容器内跑完整链路。

**验收口径（P0）**

- 发起 → 工作流启动（`getStatus().status === 'running'`），部门主管待办出现 → 同意 → 实例 `APPROVED`，`getStatus().status === 'completed'`。
- 驳回必填意见；驳回后实例 `REJECTED`，工作流 `completed`（非 failed）。
- 撤回：实例与未处理任务置 `CANCELED`，工作流 `cancelled`，不再产生 reminder。
- **重启恢复**：审批中重启 dev 进程，实例仍在等待，之后同意依旧生效（验证 journal 重放）。
- **并发双击**：同一任务并发两次同意，仅一次成功，另一次 409。
- **事务联动**：在发起事务末尾人为抛错，`sys_approval_instance` 与 `nest_workflows_instances` 里都不出现新记录（验证 `start({ transaction })`）；同意时同理，信号不得残留。
- **超时提醒**：把 `REMINDER_INTERVAL` 临时改成 `30s`，验证提醒触发后仍能继续等待（不改节点状态）。
- 非相关用户访问详情返回 403；停用模板不可发起，在途实例不受影响。

### 8.2 P1（已全部补齐）

抄送、转交、会签（`ALL` 与 `SKIPPED`）、SSE 待办推送 + 顶栏角标、邮件通知、健康检查 `workflow` 指示器、失败实例一键 `retry`。

落地说明：

- 邮件通知落在 `approval.notifier.ts`：待办（`approvalTodo`）、结果（`approvalResult`）、超时提醒（`approvalReminder`）三类模板，发送失败只记日志；
- `workflow` 健康指示器在 `/api/health` 就绪检查里，`client.list({ status: 'failed' })` 非空即 down；
- 失败重试：`ApprovalWorkflowStatusListener` 把 `workflow-failed` / `workflow-retried` 同步到 `workflow_status`，`POST /api/approval/instance/:id/retry` 仅管理员可用。

### 8.3 P2

条件分支、自选审批人、驳回后重新提交、加签、审批效率统计、`WorkflowSchedules` 驱动的周期性审批（P2 已全部落地）。

条件分支落地说明：

- 节点条件为 `{ field, operator, value }`，运算符支持 `eq / ne / gt / gte / lt / lte / in / notIn / empty / notEmpty`，存 `sys_approval_template_node.condition`（json，可空）；
- 保存模板时校验字段必须属于 `form_schema`、数值运算符的比较值必须是数字、`in / notIn` 必须有多值；前端模板抽屉在节点表格「条件」列配置并回显；
- 提交时用 `shared/utils/approval-condition.ts` 求值一次，不满足的节点直接从快照剔除（后续推进 / 详情零改动），跳过信息写入 SUBMIT 日志 `detail.skippedNodes`；全部节点都不满足时 400 拒绝发起。

自选审批人落地说明：

- 模板节点 `approver_type = SELF_SELECT`，模板上不存固定审批人；保存时跳过审批人解析，其余校验与普通节点一致；
- 发起页 `GET /api/approval/instance/availableTemplate` 在模板上附带 `selfSelectNodes`，`GET /api/approval/instance/approverCandidates` 返回可用用户（只暴露 ID / 昵称，申请人不需要用户管理权限）；
- 提交时 `nodeApprovers` 只对本次生效的自选节点校验：未选择、用户停用 / 不存在、选后为空都 400；校验通过后把用户 ID 写入快照节点 `approverValues`，后续推进与详情复用既有任务逻辑。

驳回后重新提交落地说明：

- 采用「生成新实例」而不是复用原工作流：`sys_approval_instance` 新增 `resubmit_from_id` 记录来源，原驳回单保持不变，便于对比两次提交的表单内容；
- 仍走普通 `POST /api/approval/instance/submit`，额外传 `resubmitFromId`；服务端校验来源单属于当前用户、必须使用原模板、且原单状态为 `REJECTED`；
- 前端「我的申请」仅对已驳回行展示「重新提交」，弹窗按原单模板 / 标题 / 表单值预填，自选节点带回原审批人，提交成功后生成新的在途实例。

加签落地说明：

- 沿用任务模型：新增任务与当前节点同序号，节点快照 `multiMode` 转为 `ALL`，由 `apply-decision` 在全部任务处理完后推进，不额外发信号；
- 仅当前待办人可加签，候选人复用启用用户列表（`GET /api/approval/task/signerCandidates`）；新增权限 `sys.menu.approval.task.addSigner`，加签人收到待办推送与邮件；
- 流转日志新增 `ADD_SIGNER` 动作（`sys_approval_log.action` 枚举已扩展），记录加签人与说明。

审批效率统计落地说明：

- 新增「审批效率统计」页与 `POST /api/approval/statistics/summary`：按提交时间范围返回总览（数量 / 通过率 / 平均办结时长）、模板维度、节点维度（已处理任务数 / 平均处理时长）；
- 总览与模板统计基于 `sys_approval_instance`（仅 `APPROVED` / `REJECTED` 计入办结时长），节点统计基于 `sys_approval_task` 的 `created_at → acted_at`；
- 菜单权限 `sys.menu.approval.statistics` 默认授予管理员，页面 `/approval/statistics`。

周期性审批落地说明：

- 模板新增 `periodic_enabled / periodic_cron / periodic_applicant_id`；保存、启停、删除时把 `WorkflowSchedules.upsert()` / `remove()` 同步为 `approval-periodic:<templateId>`（时区 `Asia/Shanghai`）；
- 调度触发 `approval-periodic` 工作流，每个 occurrence 在 `ctx.step()` 里生成一张表单值为空的审批实例并启动 `approval-instance`；重放取 journal，不会重复生成；
- 保存时校验 cron（交给调度器 preview 解析）、发起人可用性，并拒绝含「发起人自选」节点的模板；模板停用、无可用审批人或条件全部不满足时跳过本次生成。

部门主管审批落地说明：

- 部门新增负责人 `leader_user_id`，部门管理表单可选负责人（停用账号不能作为负责人）；
- 模板审批人类型 `DEPT_LEADER` 保存时不再报错，`approverValues` 置空；
- 提交 / 周期发起时由 `ApprovalApproverService.resolveDeptLeader()` 从申请人部门沿 `parentId` 向上查找最近的可用负责人，写入快照节点的 `approverValues`，后续推进与普通用户节点一致；
- 提交时找不到负责人直接 400；周期发起找不到则跳过本次生成。

审批委托落地说明：

- 新增 `sys_approval_delegation`（委托人、代理人、起止时间、启用开关、备注），页面 `/approval/delegation` 维护本人的规则；同一委托人的启用规则不允许时间重叠，代理人不能是自己且必须可用；
- 生成任务时统一走 `ApprovalDelegationService.resolveAssignees()`：提交首节点、`apply-decision` 推进下一节点、周期发起都会把生效中的委托规则应用到任务归属上，任务 `origin_approver_id` 记录原审批人；
- 委托只影响规则生效后新产生的任务，已有待办不受影响（仍可「转交」）；规则停用 / 过期、代理人停用或已在本节点时自动回落到原审批人，并按用户去重避免重复待办；
- 详情节点进度与「待我审批」列表返回委托来源名称，前端展示「受 XX 委托」；权限 `sys.menu.approval.delegation`（页面）与 `findPage / create / update / remove` 四个按钮，默认授予管理员。

## 9. 运维与故障处理

| 场景 | 处理 |
| --- | --- |
| 生产建表 | `migrate: false` + 部署前执行 `npx @nestjs/workflows migrate`（或把 `MySqlWorkflowStore.migrationStatements()` 交给现有迁移流程） |
| 实例卡在 `running` | 看 `client.getStatus(id, { journal: true })` 确认停在哪一步；`client.retry(id)` 重新驱动 |
| 业务已撤回但工作流仍 `running` | `cancel()` 在业务事务之外调用，可能未送达；重放 `client.cancel(id)` 即可（幂等，保留首个 reason） |
| 实例 `failed` | `journal` 里保留失败步骤与错误；修复后 `retry`，必要时 `client.purge()` 清理历史 |
| journal 过大 | 默认告警 1000 条 / 1MB；审批流程正常远低于阈值，若出现告警说明误用了 `sleep` 轮询 |
| 历史数据 | `sys_approval_*` 与 `nest_workflows_*` 需一起归档；清理脚本按 `createdAt` 分批删除并 `purge` 对应工作流 |
| 多实例 | 无需额外锁；worker lease 保证同一实例只被一个进程执行，部署时注意时钟同步 |

## 10. 风险与取舍

| 风险 | 说明 | 应对 |
| --- | --- | --- |
| 库是 1.0.0 | 官方出品但较新，API 可能在小版本调整 | 先做 §8.0 spike；把工作流用法收敛在 `approval.workflow.ts` 一个文件，替换成本可控 |
| 确定性约束 | 团队容易在 `run()` 里直接写库或 `Date.now()` | 代码评审清单 + `approval.steps.ts` 常量；后续用 lint 规则限制 `run()` 内的 `Date`/`Math.random` |
| 自写执行器 | MikroORM 无官方适配，`wrapTransaction()` / 事务语义靠自己保证 | 用 `sqlExecutorContract()` 做验收，适配器只此一个文件；出错面集中在 4 个方法 |
| 共用连接池 | 工作流轮询、DDL、业务事务共用 MikroORM 池，长事务或池过小会互相拖慢 | `mikro-orm.pool.max` 提到 15；只在 worker 节点开轮询；审批事务保持短（§4.3） |
| 两套迁移体系 | 业务表走 MikroORM，工作流表走库自带迁移 | 部署文档写清两条命令；生产禁用自动迁移 |
| 打包体积 | 服务端产物已 16MB，工作流库会再增加一部分 | 可接受；若在意，后续把 worker 拆成独立进程（`worker.enabled` 已支持） |
| 与 v1 的差异成本 | 已按 v1 开始的代码需要调整 | 目前只有方案文档，无代码，切换成本为零 |

## 11. 附：关键文件清单

```
server/modules/workflow/
├── index.ts
├── workflow.module.ts          # WorkflowsModule.forRootAsync + MySqlWorkflowStore({ executor: fromMikroOrm(em) })
├── mikro-orm.executor.ts       # SqlExecutor<'mysql'> 适配（含 wrapTransaction）
├── mikro-orm.executor.spec.ts  # sqlExecutorContract() 契约测试
└── workflow.config.ts          # 读取 IConfig['workflow']

server/apis/approval/
├── approval.module.ts          # 编排层 provider + 后续的控制器
├── approval.workflow.ts        # @Workflow('approval-instance')
├── approval.signals.ts         # WorkflowSignal 常量 + payload 类型 + key 构造
├── approval.steps.ts           # 步骤名常量（合同）与循环命名
├── approval.types.ts           # 步骤之间传递的 JSON 状态
├── approval.notifier.ts        # 提醒 / 结果通知（P0 日志，P1 邮件 + SSE）
├── approver.service.ts         # 审批人解析（USER / ROLE）
├── template/                   # 模板 controller + service（含节点、version + 1）
├── instance/                   # 发起 / 我的申请 / 待办 / 已办 / 详情 / 撤回 + 工作流读写
├── task/                       # 同意 / 驳回（任务 + 日志 + 信号同一事务）
└── index.ts

db/entities/sys-approval-*.entity.ts        # 5 张表（含 workflow_id / workflow_status）
db/migrations/Migration<时间戳>-approval.ts # 业务表 + 菜单/权限补丁
shared/enums/approval.ts                    # 状态 / 动作 / 审批人策略 / 条件运算符枚举
shared/utils/approval-condition.ts          # 条件求值（提交时按表单值过滤节点，前后端共用）
shared/dtos/for-api|for-db/approval-*.dto.ts
web/views/biz/approval/**                   # 我的申请 / 待我审批 / 我审批的 / 模板
web/components/ApprovalForm/ApprovalTimeline
```
