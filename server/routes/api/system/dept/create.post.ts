import { eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysDept } from '~db/schema'
import { db } from '~server/compat/db'
import { ErrorEnum } from '~server/enums'
import { requireCurrentUser } from '~server/runtime/context'
import { permission, requireLogin } from '~server/runtime/guards'
import { operLog } from '~server/runtime/oper-log'
import { createSystemDeptReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 新建部门；deptKey 已存在（含软删除记录）时抛错 */
export default defineValidatedHandler({
  validate: {
    body: createSystemDeptReqSchema(),
  },
  middleware: [
    requireLogin(),
    permission(PermissionEnum.SYSTEM_DEPT_CREATE),
    operLog({
      title: '部门管理',
      businessType: OperLogBusinessTypeEnum.INSERT,
      method: 'SystemDeptController_create',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDeptController_create',
      tags: ['SystemDept'],
      summary: '创建部门',
      responses: {
        200: {
          description: '请求成功',
        },
      },
    },
  },
  async handler(event) {
    const dto = await event.req.json()
    const [oldRecord] = await db
      .select({ id: sysDept.id })
      .from(sysDept)
      .where(eq(sysDept.deptKey, dto.deptKey))
      .limit(1)

    if (oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.DEPT_EXIST_ERROR),
      })
    }

    await db
      .insert(sysDept)
      .values({
        ...dto,
        isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
        createBy: requireCurrentUser().userName,
      })
  },
})
