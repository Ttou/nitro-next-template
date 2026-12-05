import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysDictType } from '~db/schema'
import { resolve } from '~server/container'
import { ErrorEnum } from '~server/core/constants/enums'
import { Database } from '~server/core/database'
import { openAPIResponses } from '~server/lib/openapi'
import { AuthGuard } from '~server/modules/auth/auth-guard'
import { RequestContext } from '~server/modules/auth/request-context'
import { OperLogService } from '~server/modules/log/oper-log'
import { createSystemDictTypeReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'

/** 新建字典类型；未删除的 dictType 已存在时抛错 */
export default defineValidatedHandler({
  validate: {
    body: createSystemDictTypeReqSchema(),
  },
  middleware: [
    AuthGuard.permission(PermissionEnum.SYSTEM_DICT_TYPE_CREATE),
    OperLogService.withOperLog({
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
    // 只和未删除的记录比对：唯一索引已含 is_delete，软删的同类型不占用名额
    const [oldRecord] = await resolve(Database).client.select({ id: sysDictType.id }).from(sysDictType).where(and(
      eq(sysDictType.isDelete, YesOrNoEnum.NO),
      eq(sysDictType.dictType, dto.dictType),
    )).limit(1)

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
