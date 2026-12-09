/** 同账号连续失败次数上限，达到后锁定 */
export const MAX_LOGIN_FAILURES = 5

/** 账号锁定时长（秒） */
export const LOGIN_LOCK_SECONDS = 10 * 60

/** 同 IP 在窗口期内的失败次数上限 */
export const MAX_IP_FAILURES = 20

/** IP 失败计数窗口（秒） */
export const IP_WINDOW_SECONDS = 10 * 60

/** 密码重置临时令牌有效期 */
export const RESET_PASSWORD_TTL = '15m'

/** 重置链接有效期（分钟），与令牌保持一致 */
export const RESET_PASSWORD_EXPIRES_MINUTES = 15

/** 同一邮箱两次找回密码的最小间隔（秒） */
export const FORGOT_COOLDOWN_SECONDS = 5 * 60

/** 同一邮箱每日找回密码次数上限 */
export const FORGOT_DAILY_MAX = 10

/** 找回密码每日计数窗口（秒） */
export const FORGOT_DAILY_WINDOW_SECONDS = 24 * 60 * 60

/** 邮箱激活临时令牌有效期 */
export const EMAIL_VERIFY_TTL = '24h'

/** 激活链接有效期（小时） */
export const EMAIL_VERIFY_EXPIRES_HOURS = 24

/** 自助注册用户的默认角色标识 */
export const DEFAULT_USER_ROLE_KEY = 'sys.role.user'
