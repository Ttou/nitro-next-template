import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysPost } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses } from '~server/lib/openapi'
import { createSystemPostReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 新建岗位；未删除的 postKey 已存在时抛错 */
export default defineValidatedHandler({
  validate: {
    body: createSystemPostReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_POST_CREATE),
    OperLogService.operLog({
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
    // 只和未删除的记录比对：唯一索引已含 is_delete，软删的同 key 岗位不占用名额
    const [oldRecord] = await resolve(Database).client.select({ id: sysPost.id }).from(sysPost).where(and(
      eq(sysPost.isDelete, YesOrNoEnum.NO),
      eq(sysPost.postKey, dto.postKey),
    )).limit(1)

    if (oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.POST_EXIST_ERROR),
      })
    }

    await resolve(Database).client.insert(sysPost).values({
      ...dto,
      isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
      createBy: resolve(RequestContext).requireCurrentUser().userName,
    })
  },
})
