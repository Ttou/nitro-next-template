import { eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysDept } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { getDb } from '~server/container/infra/db'
import { openAPIResponses } from '~server/lib/openapi'
import { requireCurrentUser } from '~server/modules/auth/context'
import { permission } from '~server/modules/auth/guards'
import { operLog } from '~server/modules/log/oper-log'
import { createSystemDeptReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 新建部门；deptKey 已存在（含软删除记录）时抛错 */
export default defineValidatedHandler({
  validate: {
    body: createSystemDeptReqSchema(),
  },
  middleware: [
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
    const [oldRecord] = await getDb()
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

    await getDb()
      .insert(sysDept)
      .values({
        ...dto,
        isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
        createBy: requireCurrentUser().userName,
      })
  },
})
