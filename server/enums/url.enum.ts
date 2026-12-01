import { Enum } from 'enum-plus'

/**
 * 依赖的外部服务地址
 */
export const UrlEnum = Enum({
  /** 第三方 IP 归属地解析接口（登录日志记录 IP 地区时使用） */
  IP_PARSER: { value: 'https://zj.v.api.aa1.cn/api/ip-taobao', label: 'IP解析' },
})
