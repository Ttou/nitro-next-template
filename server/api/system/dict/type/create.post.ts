import { eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysDictType } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthGuard } from '~server/container/modules/auth/auth-guard'
import { RequestContext } from '~server/container/modules/auth/request-context'
import { OperLogService } from '~server/container/modules/log/oper-log'
import { openAPIResponses } from '~server/lib/openapi'
import { createSystemDictTypeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 新建字典类型；dictType 已存在（含软删除记录）时抛错 */
export default defineValidatedHandler({
  validate: {
    body: createSystemDictTypeReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_DICT_TYPE_CREATE),
    OperLogService.operLog({
      title: '字典类型',
      businessType: OperLogBusinessTypeEnum.INSERT,
      method: 'SystemDictTypeController_create',
    }),
  ],
  meta: {
    openAPI: {
      operationId: 'SystemDictType_create',
      tags: ['SystemDictType'],
      summary: '创建字典类型',
      responses: openAPIResponses(),
    },
  },
  async handler(event) {
    const dto = await event.req.json()
    const [oldRecord] = await resolve(Database).client.select({ id: sysDictType.id }).from(sysDictType).where(eq(sysDictType.dictType, dto.dictType)).limit(1)

    if (oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.DICT_TYPE_EXIST_ERROR),
      })
    }

    await resolve(Database).client.insert(sysDictType).values({
      ...dto,
      isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
      createBy: resolve(RequestContext).requireCurrentUser().userName,
    })
  },
})
