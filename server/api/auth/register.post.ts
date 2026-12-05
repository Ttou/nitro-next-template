import { and, eq, or } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { relUserRole, sysRole, sysUser } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { getDb } from '~server/container/infra/db'
import { AuthMailService } from '~server/container/modules/auth/auth-mail'
import { AuthSecurityService } from '~server/container/modules/auth/auth-security'
import { bcryptCrypto } from '~server/lib/hash'
import { openAPIResponses } from '~server/lib/openapi'
import { registerReqSchema, registerResSchema } from '~shared/dtos'
import { passwordText } from '~shared/dtos/zod'
import { YesOrNoEnum } from '~shared/enums'
import { generateId } from '~shared/utils'

/** 自助注册用户的默认角色标识 */
const DEFAULT_USER_ROLE_KEY = 'sys.role.user'

/**
 * 自助注册
 *
 * 注册成功后账号处于未激活状态，必须通过邮件中的一次性令牌激活后才能登录。
 */
export default defineValidatedHandler({
  validate: {
    body: registerReqSchema(),
  },
  meta: {
    openAPI: {
      operationId: 'Auth_register',
      tags: ['Auth'],
      summary: '自助注册',
      responses: openAPIResponses(registerResSchema()),
    },
  },
  async handler(event) {
    if (!(await resolve(AuthSecurityService).isRegisterEnabled())) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.REGISTER_DISABLED_ERROR),
      })
    }

    const dto = await event.req.json()
    const password = resolve(AuthSecurityService).decryptPassword(dto.password, '密码格式不正确')
    const passwordCheck = passwordText().safeParse(password)

    if (!passwordCheck.success) {
      throw new HTTPError({
        status: 400,
        message: passwordCheck.error.issues[0]?.message ?? '密码格式不正确',
      })
    }

    const [oldRecord] = await getDb()
      .select({ id: sysUser.id })
      .from(sysUser)
      .where(or(
        eq(sysUser.userName, dto.userName),
        eq(sysUser.email, dto.email),
      ))
      .limit(1)

    if (oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.ACCOUNT_OR_EMAIL_EXIST_ERROR),
      })
    }

    const [role] = await getDb()
      .select({ id: sysRole.id })
      .from(sysRole)
      .where(and(
        eq(sysRole.roleKey, DEFAULT_USER_ROLE_KEY),
        eq(sysRole.isDelete, YesOrNoEnum.NO),
      ))
      .limit(1)

    if (!role) {
      throw new HTTPError({
        status: 500,
        message: `缺少默认角色 ${DEFAULT_USER_ROLE_KEY}，请执行 pnpm db:seed`,
      })
    }

    const user = {
      id: generateId(),
      userName: dto.userName,
      nickName: dto.nickName,
      email: dto.email,
      password: await bcryptCrypto(password),
      passwordUpdatedAt: new Date(),
      isAvailable: YesOrNoEnum.YES,
      isEmailVerified: YesOrNoEnum.NO,
      isDelete: YesOrNoEnum.NO,
    }

    await getDb().transaction(async (tx) => {
      await tx.insert(sysUser).values(user)
      await tx.insert(relUserRole).values({ userId: user.id, roleId: role.id })
    })

    await resolve(AuthMailService).sendVerifyEmail(user)

    return {
      message: '注册成功，请查收激活邮件，激活后即可登录',
    }
  },
})
