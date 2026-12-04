import { and, eq } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { sysUser } from '~db/schema'
import { getXltInstance } from '~server/compat/auth'
import { db } from '~server/compat/db'
import { bcryptCrypto } from '~server/compat/hash'
import { ErrorEnum } from '~server/enums'
import { openAPIResponseSchema } from '~server/openapi/schema'
import { assertPasswordNotReused, recordPasswordChange } from '~server/runtime/password-policy'
import { resetPasswordReqSchema, resetPasswordResSchema } from '~shared/dtos'
import { YesOrNoEnum } from '~shared/enums'

/**
 * 重置密码
 *
 * 临时令牌由存储层原子消费，重复提交会直接失效；成功后踢掉全部在线会话。
 */
export default defineValidatedHandler({
  validate: {
    body: resetPasswordReqSchema(),
  },
  meta: {
    openAPI: {
      operationId: 'AuthController_resetPassword',
      tags: ['Auth'],
      summary: '重置密码',
      responses: {
        200: {
          description: '请求成功',
          schema: openAPIResponseSchema(resetPasswordResSchema()),
        },
      },
    },
  },
  async handler(event) {
    const dto = await event.req.json()
    const { stpLogic } = getXltInstance()
    const loginId = await stpLogic.consumeTempToken(dto.token)

    if (!loginId) {
      throw new HTTPError({
        status: 400,
        message: '重置链接已失效或已使用，请重新发起',
      })
    }

    const [user] = await db
      .select()
      .from(sysUser)
      .where(and(
        eq(sysUser.id, loginId),
        eq(sysUser.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!user) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR),
      })
    }

    await assertPasswordNotReused(user, dto.newPassword)

    const oldPasswordHash = user.password
    const password = await bcryptCrypto(dto.newPassword)

    // 历史密码裁剪、新历史写入与密码更新必须原子完成，任一步失败整体回滚
    await db.transaction(async (tx) => {
      await tx
        .update(sysUser)
        .set({
          password,
          passwordUpdatedAt: new Date(),
        })
        .where(eq(sysUser.id, loginId))

      await recordPasswordChange(tx, loginId, oldPasswordHash)
    })

    // 密码已变更，登出该账号全部设备的在线会话
    await stpLogic.logoutByLoginId(loginId)

    return {
      message: '密码重置成功，请重新登录',
    }
  },
})
