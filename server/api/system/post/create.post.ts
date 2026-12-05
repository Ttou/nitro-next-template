import { eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysPost } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { getDb } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { openAPIResponses } from '~server/lib/openapi'
import { operLog } from '~server/modules/log/oper-log'
import { createSystemPostReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 新建岗位；postKey 已存在（含软删除记录）时抛错 */
export default defineValidatedHandler({
  validate: {
    body: createSystemPostReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_POST_CREATE),
    operLog({
      title: '岗位管理',
      businessType: OperLogBusinessTypeEnum.INSERT,
      method: 'SystemPostController_create',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemPost_create',
      tags: ['SystemPost'],
      summary: '创建岗位',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const dto = await event.req.json()
    const [oldRecord] = await getDb()
      .select({ id: sysPost.id })
      .from(sysPost)
      .where(eq(sysPost.postKey, dto.postKey))
      .limit(1)

    if (oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.POST_EXIST_ERROR),
      })
    }

    await getDb()
      .insert(sysPost)
      .values({
        ...dto,
        isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
        createBy: resolve(RequestContext).requireCurrentUser().userName,
      })
  },
})
