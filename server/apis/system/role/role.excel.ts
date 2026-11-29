import { z } from 'zod'
import { defineExcel } from '~nestjs-modules/excel'
import { DataScopeEnum, YesOrNoEnum } from '~shared/enums'
import { enumLabelField, lazySchema } from '~shared/utils'

/**
 * 系统角色导入列
 *
 * 枚举列填写标签（如「全部数据」「是」），导入时按标签反查枚举值
 */
export const importSystemRoleSchema = lazySchema(() => z.object({
  roleKey: z.string().describe('角色标识'),
  roleName: z.string().describe('角色名称'),
  dataScope: z.string().describe('数据范围'),
  isAvailable: z.string().describe('是否可用'),
  remark: z.string().describe('备注'),
}))

export type ImportSystemRoleSerDto = z.infer<ReturnType<typeof importSystemRoleSchema>>

/**
 * 系统角色导入模板
 */
export const importSystemRoleExcel = lazySchema(() => defineExcel({
  fileName: '系统角色导入模板.xlsx',
  sheetName: '系统角色',
  schema: importSystemRoleSchema(),
}))

/**
 * 系统角色导出表
 */
export const exportSystemRoleExcel = lazySchema(() => defineExcel({
  fileName: '系统角色.xlsx',
  schema: z.object({
    id: z.string().describe('ID'),
    roleKey: z.string().describe('角色键值'),
    roleName: z.string().describe('角色名称'),
    dataScope: enumLabelField(DataScopeEnum).describe('数据范围'),
    isAvailable: enumLabelField(YesOrNoEnum).describe('是否可用'),
    remark: z.string().describe('备注'),
    createBy: z.string().describe('创建人'),
    createdAt: z.date().describe('创建时间'),
    updateBy: z.string().describe('更新人'),
    updatedAt: z.date().describe('更新时间'),
  }),
}))
