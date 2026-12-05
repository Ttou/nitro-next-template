import { and, eq, or } from 'drizzle-orm'
import { defineValidatedHandler, HTTPError } from 'nitro/h3'
import { relUserRole, sysRole, sysUser } from '~db/schema'
import { ErrorEnum } from '~server/constants/enums'
import { resolve } from '~server/container'
import { Database } from '~server/container/infra/db'
import { AuthMailService } from '~server/container/modules/auth/auth-mail'
import { AuthSecurityService } from '~server/container/modules/auth/auth-security'
import { getClientIp } from '~server/lib/client-ip'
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
 * 入口无需登录，因此必须自带防滥用：IP 频率限制、图形验证码与发信冷却。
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
    const security = resolve(AuthSecurityService)

    if (!(await security.isRegisterEnabled())) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.REGISTER_DISABLED_ERROR),
      })
    }

    const dto = await event.req.json()
    const ip = getClientIp(event)

    await security.assertIpNotBlocked(ip)

    if (await security.isCaptchaEnabled()) {
      await security.verifyCaptcha(dto.captchaId, dto.captchaValue, ip)
    }

    await security.assertRegisterAllowed(ip)

    const password = security.decryptPassword(dto.password, '密码格式不正确')
    const passwordCheck = passwordText().safeParse(password)

    if (!passwordCheck.success) {
      throw new HTTPError({
        status: 400,
        message: passwordCheck.error.issues[0]?.message ?? '密码格式不正确',
      })
    }

    // 只和未删除的记录比对：唯一索引已含 is_delete，软删的同名账号不占用名额
    const [oldRecord] = await resolve(Database).client.select({ id: sysUser.id }).from(sysUser).where(and(
      eq(sysUser.isDelete, YesOrNoEnum.NO),
      or(
        eq(sysUser.userName, dto.userName),
        eq(sysUser.email, dto.email),
      ),
    )).limit(1)

    if (oldRecord) {
      throw new HTTPError({
        status: 400,
        message: ErrorEnum.label(ErrorEnum.ACCOUNT_OR_EMAIL_EXIST_ERROR),
      })
    }

    // 发信冷却放在建号之前：先占住额度再建号，避免留下一批收不到激活邮件的账号
    if (!(await security.allowMailSend('verify', dto.email))) {
      throw new HTTPError({
        status: 429,
        message: ErrorEnum.label(ErrorEnum.REQUEST_TOO_MANY_ERROR),
      })
    }

    const [role] = await resolve(Database).client.select({ id: sysRole.id }).from(sysRole).where(and(
      eq(sysRole.roleKey, DEFAULT_USER_ROLE_KEY),
      eq(sysRole.isDelete, YesOrNoEnum.NO),
    )).limit(1)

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

    await resolve(Database).client.transaction(async (tx) => {
      await tx.insert(sysUser).values(user)
      await tx.insert(relUserRole).values({ userId: user.id, roleId: role.id })
    })

    await resolve(AuthMailService).sendVerifyEmail(user)

    return {
      message: '注册成功，请查收激活邮件，激活后即可登录',
    }
  },
})
