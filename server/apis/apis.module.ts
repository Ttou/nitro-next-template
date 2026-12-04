/**
 * 接口层聚合模块：绞杀期仅保留邮件与存储接口，其余业务已迁移至 h3 路由。
 */
import { Module } from '@nestjs/common'
import { RouterModule } from '@nestjs/core'
import { StorageModule } from './storage'
import { SystemMailModule } from './system'

@Module({
  imports: [
    StorageModule,
    SystemMailModule,
    RouterModule.register([
      {
        path: 'api',
        children: [
          {
            path: 'storage',
            module: StorageModule,
          },
          {
            path: 'system',
            children: [
              {
                path: 'mail',
                module: SystemMailModule,
              },
            ],
          },
        ],
      },
    ]),
  ],
})
/** 汇总存储与邮件等尚未迁移的接口模块 */
export class ApisModule {}
