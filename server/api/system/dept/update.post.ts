import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysDept } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { getDb } from '~server/container/infra/db'
import { openAPIResponses } from '~server/lib/openapi'
import { requireCurrentUser } from '~server/modules/auth/context'
import { permission } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { updateSystemDeptReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 更新部门基础信息，定位条件包含 deptKey */
export default defineValidatedHandler({
  validate: {
    body: updateSystemDeptReqSchema(),
  },
  middleware: [
    permission(PermissionEnum.SYSTEM_DEPT_UPDATE),
    operLog({
      title: '部门管理',
      businessType: OperLogBusinessTypeEnum.UPDATE,
      method: 'SystemDeptController_update',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDept_update',
      tags: ['SystemDept'],
      summary: '更新部门',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const { id, deptKey, ...rest } = await event.req.json()
    const [oldRecord] = await getDb()
      .select({ id: sysDept.id })
      .from(sysDept)
      .where(and(
        eq(sysDept.id, id),
        eq(sysDept.deptKey, deptKey),
        eq(sysDept.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.DEPT_NOT_FOUND_ERROR),
      })
    }

    await getDb()
      .update(sysDept)
      .set({
        ...rest,
        updateBy: requireCurrentUser().userName,
      })
      .where(eq(sysDept.id, id))
  },
})
