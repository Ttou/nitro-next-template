import type { EntityManager, MikroORM, TransactionOptions } from '@mikro-orm/core'
import type { TransactionalAdapter } from '@nestjs-cls/transactional'
import { MikroORM as MikroOrmProvider } from '@mikro-orm/core'

/**
 * nestjs-cls 事务插件的 MikroORM 适配器。
 *
 * 事务对象为 MikroORM 的 `EntityManager`：开始事务时创建一个事务内的 fork EM，
 * 回调结束由 MikroORM 自动 flush 并提交；异常时整段写入一起回滚。
 * 使用方注入 `TransactionHost<TransactionalAdapterMikroOrm>`，在事务内通过 `txHost.tx` 取 EM。
 */
export class TransactionalAdapterMikroOrm implements TransactionalAdapter<MikroORM, EntityManager, TransactionOptions> {
  /** 事务连接：默认注入 @mikro-orm/nestjs 注册的 MikroORM 实例 */
  connectionToken: any

  constructor(connectionToken: any = MikroOrmProvider) {
    this.connectionToken = connectionToken
  }

  optionsFactory(orm: MikroORM) {
    return {
      wrapWithTransaction: async (
        options: TransactionOptions,
        fn: (...args: any[]) => Promise<any>,
        setTx: (tx?: EntityManager) => void,
      ) => {
        return orm.em.transactional(async (txEm) => {
          setTx(txEm)
          return fn()
        }, options)
      },
      wrapWithNestedTransaction: async (
        options: TransactionOptions,
        fn: (...args: any[]) => Promise<any>,
        setTx: (tx?: EntityManager) => void,
        tx: EntityManager,
      ) => {
        // 已在事务中时，MikroORM 会把再次开启的事务实现为基于 savepoint 的嵌套事务
        return tx.transactional(async (nestedEm) => {
          setTx(nestedEm)
          return fn()
        }, options)
      },
      getFallbackInstance: () => orm.em,
    }
  }
}
