import { ApiProperty } from '@nestjs/swagger'

/**
 * 导入失败明细
 *
 * `values` 与导入表头顺序一致，便于前端直接回填为表格并下载。
 */
export class ImportFailureDto {
  @ApiProperty({ description: 'Excel 行号' })
  row!: number

  @ApiProperty({ description: '失败原因' })
  reason!: string

  @ApiProperty({
    description: '原始行数据（与导入表头顺序一致）',
    type: [String],
  })
  values!: string[]
}

/**
 * 导入任务创建结果
 *
 * 文件解析后返回任务 ID，进度与结果通过 SSE 推送。
 */
export class ImportTaskStartResDto {
  @ApiProperty({ description: '导入任务 ID' })
  taskId!: string
}

/**
 * 通用导入结果
 */
export class ImportResultDto {
  @ApiProperty({ description: '成功数' })
  success!: number

  @ApiProperty({ description: '失败数' })
  fail!: number

  @ApiProperty({
    description: '导入表头',
    type: [String],
  })
  headers!: string[]

  @ApiProperty({
    description: '失败明细',
    type: [ImportFailureDto],
  })
  items!: ImportFailureDto[]
}
