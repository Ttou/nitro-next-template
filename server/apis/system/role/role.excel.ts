import { z } from 'zod'
import { defineExcel } from '~nestjs-modules/excel'
import { DataScopeEnum, YesOrNoEnum } from '~shared/enums'
import { enumLabelField, lazySchema } from '~shared/utils'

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
