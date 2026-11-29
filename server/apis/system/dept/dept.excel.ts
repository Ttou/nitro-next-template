import { z } from 'zod'
import { defineExcel } from '~nestjs-modules/excel'
import { lazySchema } from '~shared/utils'

/**
 * 系统部门导入列
 *
 * 上级部门用「部门标识」关联，同一文件内可先建父级再建子级
 */
export const importSystemDeptSchema = lazySchema(() => z.object({
  deptKey: z.string().describe('部门标识'),
  deptName: z.string().describe('部门名称'),
  parentKey: z.string().describe('上级部门标识'),
  isAvailable: z.string().describe('是否可用'),
  remark: z.string().describe('备注'),
}))

export type ImportSystemDeptSerDto = z.infer<ReturnType<typeof importSystemDeptSchema>>

/**
 * 系统部门导入模板
 */
export const importSystemDeptExcel = lazySchema(() => defineExcel({
  fileName: '系统部门导入模板.xlsx',
  sheetName: '系统部门',
  schema: importSystemDeptSchema(),
}))
