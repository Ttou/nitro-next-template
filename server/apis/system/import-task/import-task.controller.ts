import { Controller, Query, Sse } from '@nestjs/common'
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger'
import { ImportTaskService } from './import-task.service'

@ApiTags('系统导入接口')
@ApiBearerAuth()
@Controller()
export class SystemImportTaskController {
  constructor(
    private importTaskService: ImportTaskService,
  ) {}

  @ApiExcludeEndpoint()
  @Sse('stream')
  stream(@Query('taskId') taskId: string) {
    return this.importTaskService.stream(taskId)
  }
}
