import { defineValidatedHandler, getQuery, HTTPError } from 'nitro/h3'
import { resolve } from '~server/container'
import { maskConfigValue } from '~server/core/constants/config.constant'
import { ErrorEnum } from '~server/core/constants/enums'
import { openAPIResponses } from '~server/lib/openapi'
import { SysConfigService } from '~server/modules/system/sys-config'
import { findSystemConfigByKeyReqSchema, sysConfigEntitySchema } from '~shared/dtos'

/** 按 configKey 查询，结果与内部读取共用缓存；写操作会主动清除对应缓存 */
export default defineValidatedHandler({
  validate: {
    query: findSystemConfigByKeyReqSchema(),
  },
  meta: {
    openAPI: {
      operationId: 'SystemConfig_findByKey',
      tags: ['SystemConfig'],
      summary: '根据键名查询系统配置',
      // nitro-openapi-schemas 不会把 schema 上的 description 提升到参数层，这里显式补齐
      parameters: [
        {
          name: 'configKey',
          in: 'query',
          required: true,
          description: '参数键名',
          schema: { type: 'string' },
        },
      ],
      responses: openAPIResponses(sysConfigEntitySchema()),
    },
  },
  async handler(event) {
    // validate.query 已在进入 handler 前校验过，这里直接取已规范化的字符串
    const { configKey } = getQuery<{ configKey: string }>(event)
    const record = await resolve(SysConfigService).getRow(configKey)

    if (!record) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.CONFIG_NOT_FOUND_ERROR),
      })
    }

    return maskConfigValue(record)
  },
})
