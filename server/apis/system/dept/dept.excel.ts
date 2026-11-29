import { z } from 'zod'
import { defineExcel } from '~nestjs-modules/excel'
import { YesOrNoEnum } from '~shared/enums'
import { enumLabelField, lazySchema } from '~shared/utils'

/**
 * 系统部门导出表
 */
export const exportSystemDeptExcel = lazySchema(() => defineExcel({
  fileName: '系统部门.xlsx',
  schema: z.object({
    id: z.string().describe('ID'),
    deptKey: z.string().describe('部门标识'),
    deptName: z.string().describe('部门名称'),
    parentKey: z.string().describe('上级部门标识'),
    isAvailable: enumLabelField(YesOrNoEnum).describe('是否可用'),
    remark: z.string().describe('备注'),
    createBy: z.string().describe('创建人'),
    createdAt: z.date().describe('创建时间'),
    updateBy: z.string().describe('更新人'),
    updatedAt: z.date().describe('更新时间'),
  }),
}))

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
