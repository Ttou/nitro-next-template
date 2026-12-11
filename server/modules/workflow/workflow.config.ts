import type { WorkflowsModuleOptions, WorkflowsOptionsFactory } from '@nestjs/workflows'
import type { IConfig } from '~server/config'
import { Injectable } from '@nestjs/common'
import { ConfigService } from '~server/config'

/**
 * 工作流模块配置工厂：worker 开关、并发与轮询间隔读全局配置的 `workflow` 命名空间
 *
 * 这些值在 worker 启动时消费，改动需重启；`worker.enabled` 为 false 时本进程只发号不执行，
 * 便于把 worker 拆到独立进程 / 节点。
 */
@Injectable()
export class WorkflowModuleOptions implements WorkflowsOptionsFactory {
  constructor(private readonly configService: ConfigService) {}

  createWorkflowsOptions(): WorkflowsModuleOptions {
    const { workerEnabled, concurrency, pollInterval } = this.configService.getOrThrow<IConfig['workflow']>('workflow')

    return {
      worker: {
        enabled: workerEnabled,
        concurrency,
        pollInterval,
      },
    }
  }
}
