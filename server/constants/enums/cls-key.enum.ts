import { Enum } from 'enum-plus'

/**
 * CLS（AsyncLocalStorage）上下文中存放的键名
 */
export const ClsKeyEnum = Enum({
  /** 当前请求的登录用户信息，由鉴权守卫写入 */
  CURRENT_USER: 'user',
})
