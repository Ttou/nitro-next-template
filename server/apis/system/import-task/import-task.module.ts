import { Module } from '@nestjs/common'
import { SystemConfigModule } from '../config/config.module'
import { SystemDeptModule } from '../dept/dept.module'
import { SystemDictDataModule } from '../dict/data/data.module'
import { SystemDictTypeModule } from '../dict/type/type.module'
import { SystemPostModule } from '../post/post.module'
import { SystemRoleModule } from '../role/role.module'
import { SystemUserModule } from '../user/user.module'
import { SystemImportTaskController } from './import-task.controller'
import { ImportTaskService } from './import-task.service'

/**
 * 导入任务模块：聚合各业务模块的导入服务，对外提供统一的导入进度订阅接口
 */
@Module({
  imports: [
    SystemConfigModule,
    SystemDeptModule,
    SystemDictTypeModule,
    SystemDictDataModule,
    SystemPostModule,
    SystemRoleModule,
    SystemUserModule,
  ],
  controllers: [SystemImportTaskController],
  providers: [ImportTaskService],
})
export class SystemImportTaskModule {}
