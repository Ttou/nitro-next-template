import { EntityManager } from '@mikro-orm/mysql'
import { Global, Module } from '@nestjs/common'
import { WorkflowsModule, WorkflowStorage } from '@nestjs/workflows'
import { MySqlWorkflowStore } from '@nestjs/workflows/mysql'
import { ConfigService } from '~server/config'
import { APP_ENV, AppEnvEnum } from '~server/constants'
import { fromMikroOrm } from './mikro-orm.executor'
import { WorkflowModuleOptions } from './workflow.config'

/**
 * 工作流基础设施：全局注册 `@nestjs/workflows`，并通过 MikroORM 执行器接上 MySQL 存储。
 *
 * - 工作流表（`nest_workflows_*`）由库自己建与迁移，不进 MikroORM 实体与 `db/migrations`；
 * - store 必须由 provider 创建（模块配置里没有 store 字段）：它在构造时把自己注册进 `WorkflowStorage`，
 *   并在 `onModuleInit` 里检查 / 迁移表结构，早于 worker 启动；
 * - `migrate` 只在生产关闭，部署前用 `npx @nestjs/workflows migrate` 单独执行，避免多实例同时建表。
 */
@Global()
@Module({
  imports: [
    WorkflowsModule.forRootAsync({
      inject: [ConfigService],
      useClass: WorkflowModuleOptions,
    }),
  ],
  providers: [
    {
      provide: MySqlWorkflowStore,
      inject: [EntityManager, WorkflowStorage],
      useFactory: (em: EntityManager, storage: WorkflowStorage) => new MySqlWorkflowStore(
        {
          executor: fromMikroOrm(em),
          schema: 'nest_workflows',
          migrate: APP_ENV !== AppEnvEnum.PROD,
        },
        storage,
      ),
    },
  ],
})
export class WorkflowModule {}
