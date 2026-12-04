/**
 * 接口层聚合模块：绞杀期仅保留存储接口，其余业务已迁移至 h3 路由。
 */
import { Module } from '@nestjs/common'
import { RouterModule } from '@nestjs/core'
import { StorageModule } from './storage'

@Module({
  imports: [
    StorageModule,
    RouterModule.register([
      {
        path: 'api',
        children: [
          {
            path: 'storage',
            module: StorageModule,
          },
        ],
      },
    ]),
  ],
})
/** 汇总尚未迁移的存储接口模块 */
export class ApisModule {}
