import type { EntityManager, Transaction } from '@mikro-orm/mysql'
import type { SqlExecutor, SqlTransaction } from '@nestjs/workflows/mysql'

/**
 * 把 MikroORM 适配成工作流库（`@nestjs/workflows`）的 MySQL 执行器。
 *
 * 库没有 MikroORM 适配器：语句走 `em.getConnection().execute()`（连接池级别，逐语句取连接），
 * 事务走 `em.transactional()`；应用自己开的事务通过 `wrapTransaction()` 加入，
 * 这样 `WorkflowClient.start()` / `signal()` 带的 `{ transaction }` 能与业务写入同一个事务提交。
 *
 * 契约测试见 `mikro-orm.executor.spec.ts`（`@nestjs/store-kit/testing` 的 `sqlExecutorContract()`）。
 */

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
