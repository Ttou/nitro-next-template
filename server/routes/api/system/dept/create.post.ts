import { eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysDept } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { db } from '~server/infra/db'
import { requireCurrentUser } from '~server/modules/auth/context'
import { permission, requireLogin } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { openAPIResponses } from '~server/openapi/schema'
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
      operationId: 'SystemDept_create',
      tags: ['SystemDept'],
      summary: '创建部门',
      responses: openAPIResponses(),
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
