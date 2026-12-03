import type { HttpContext } from '@xlt-token/core'
import type { SQL } from 'drizzle-orm'
import type { Database } from '~db/database'
import type { ICtxClsStore, IRequest, IResponse } from '../../interfaces'
import { Inject, Injectable, UnauthorizedException } from '@nestjs/common'
import { InjectDrizzle } from '@nestjs/drizzle'
import { eq, inArray, or } from 'drizzle-orm'
import { pick, uniqBy } from 'es-toolkit'
import { CLS_REQ, CLS_RES, ClsService } from 'nestjs-cls'
import { match } from 'ts-pattern'
import { relUserDept, sysDept, sysUser } from '~db/schema'

import { ClsKeyEnum, ErrorEnum } from '~server/enums'
import { PasswordPolicyService } from '~server/modules/password'
import { DataScopeEnum, YesOrNoEnum } from '~shared/enums'

/**
 * 请求上下文服务：基于 CLS 保存当前请求与登录用户，并提供数据权限、系统开关等查询能力。
 *
 * 用户快照在鉴权通过时写入，后续业务直接读取即可，避免每次请求重复查库。
 */
@Injectable()
export class ContextService {
  constructor(
    @Inject(CLS_REQ) private request: IRequest,
    @Inject(CLS_RES) private response: IResponse,
    private clsService: ClsService<ICtxClsStore>,
    @InjectDrizzle() private db: Database,
    private passwordPolicyService: PasswordPolicyService,
  ) {}

  /**
   * 获取当前请求对象
   */
  getRequest() {
    return this.request
  }

  /**
   * 设置当前用户
   */
  async setCurrentUser(loginId: string) {
    const user = await this.db.query.sysUser.findFirst({
      where: {
        id: loginId,
      },
      columns: {
        password: false,
      },
      with: {
        depts: true,
        roles: {
          with: {
            menus: true,
            depts: true,
          },
        },
      },
    })

    if (!user) {
      throw new UnauthorizedException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
    }

    const { roles, depts, ...rest } = user
    const roleList = [...roles]
    const permissions = uniqBy(roleList.map(role => [...role.menus]).flat(1), menu => menu.id).map(menu => menu.menuKey) || []
    const _roles = roleList.map(role => role.roleKey) || []
    const currentUser = {
      ...pick(rest, ['id', 'userName']),
      permissions,
      roles: _roles,
      passwordExpired: await this.passwordPolicyService.isPasswordExpired(user),
      deptIds: [...depts].map(dept => dept.id),
      dataScopes: roleList.map(role => ({
        scope: role.dataScope,
        deptIds: [...role.depts].map(dept => dept.id),
      })),
    }

    this.clsService.set(ClsKeyEnum.CURRENT_USER, currentUser)
  }

  /**
   * 获取当前用户
   */
  getCurrentUser() {
    return this.clsService.get(ClsKeyEnum.CURRENT_USER)
  }

  /**
   * 当前用户的数据范围过滤条件
   *
   * 任一角色为「全部数据」时返回 null（不受限）；
   * 否则取并集：本人、自定义部门、本部门、本部门及以下
   */
  async getUserDataScopeFilter(): Promise<SQL | null> {
    const user = this.getCurrentUser()

    if (user.dataScopes.some(item => item.scope === DataScopeEnum.ALL)) {
      return null
    }

    const deptIds = new Set<string>()
    let needChildrenDepts = false

    for (const item of user.dataScopes) {
      if (item.scope === DataScopeEnum.CUSTOM) {
        item.deptIds.forEach(id => deptIds.add(id))
      }
      else if (item.scope === DataScopeEnum.DEPT) {
        user.deptIds.forEach(id => deptIds.add(id))
      }
      else if (item.scope === DataScopeEnum.DEPT_AND_CHILD) {
        needChildrenDepts = true
      }
    }

    if (needChildrenDepts && user.deptIds.length > 0) {
      const allDepts = await this.db
        .select({
          id: sysDept.id,
          parentId: sysDept.parentId,
        })
        .from(sysDept)
        .where(eq(sysDept.isDelete, YesOrNoEnum.NO))
      const childrenMap = new Map<string, string[]>()
      for (const dept of allDepts) {
        if (dept.parentId) {
          childrenMap.set(dept.parentId, [
            ...childrenMap.get(dept.parentId) ?? [],
            dept.id,
          ])
        }
      }

      const queue = [...user.deptIds]
      while (queue.length > 0) {
        const parentId = queue.pop()!
        deptIds.add(parentId)
        for (const childId of childrenMap.get(parentId) ?? []) {
          if (!deptIds.has(childId)) {
            queue.push(childId)
          }
        }
      }
    }

    const deptUserIds = deptIds.size > 0
      ? this.db
          .select({ userId: relUserDept.userId })
          .from(relUserDept)
          .where(inArray(relUserDept.deptId, [...deptIds]))
      : undefined

    return or(
      eq(sysUser.id, user.id),
      deptUserIds
        ? inArray(sysUser.id, deptUserIds)
        : undefined,
    ) ?? null
  }

  /**
   * 验证码大小写敏感
   */
  async isCaptchaCaseSensitive() {
    const captchaCaseSensitiveConfig = await this.findConfig('sys.captcha.caseSensitive')

    return captchaCaseSensitiveConfig!.configValue === YesOrNoEnum.YES
  }

  /**
   * 是否启用登录验证码
   *
   * 配置缺失时保持启用，避免误关闭安全校验
   */
  async isCaptchaEnabled() {
    const captchaEnabledConfig = await this.findConfig('sys.captcha.enabled')

    return captchaEnabledConfig
      ? captchaEnabledConfig.configValue === YesOrNoEnum.YES
      : true
  }

  /**
   * 是否开启自助注册
   *
   * 配置缺失时默认关闭，避免未配置环境被批量注册
   */
  async isRegisterEnabled() {
    const registerEnabledConfig = await this.findConfig('sys.register.enabled')

    return registerEnabledConfig
      ? registerEnabledConfig.configValue === YesOrNoEnum.YES
      : false
  }

  /**
   * 获取用户初始密码
   */
  async getInitPassword() {
    const initPasswordConfig = await this.findConfig('sys.user.initPassword')

    return initPasswordConfig!.configValue
  }

  /**
   * 创建 HTTP 上下文
   * @description xlt-token 专用
   * @link https://xlt-token.doc.weipc0110.cn/core/getting-started#%E5%AE%9E%E7%8E%B0-httpcontext
   */
  createHttpContext(): HttpContext {
    const { request, response } = this
    const state = request._xltState ??= {}

    return {
      headers: {
        get(name) {
          const value = request.headers[name.toLowerCase()]
          return Array.isArray(value)
            ? value.join(', ')
            : (value ?? null)
        },
      },
      // 没有用到 cookie，所以返回 null
      cookies: {
        get(_name) {
          return null
        },
      },
      query: {
        get(name) {
          return request.query[name] ?? null
        },
      },
      state,
      setHeader(name, value) {
        response.header(name, value)
      },
      // 没有用到 cookie，所以不设置
      setCookie(_name, _value, _options) {},
      raw<T = unknown>() {
        return request as T
      },
    }
  }

  /**
   * 按创建/更新场景回填审计字段（createBy / updateBy）为当前用户名
   */
  bindCurrentUserToEntity<T extends { createBy: string | null, updateBy: string | null }>(entity: T, bindType: 'create' | 'update') {
    match(bindType).with('create', () => {
      entity.createBy = this.getCurrentUser().userName
    }).with('update', () => {
      entity.updateBy = this.getCurrentUser().userName
    }).exhaustive()
  }

  /** 读取未删除的配置项 */
  private async findConfig(configKey: string) {
    return await this.db.query.sysConfig.findFirst({
      where: {
        configKey,
        isDelete: YesOrNoEnum.NO,
      },
    })
  }
}
