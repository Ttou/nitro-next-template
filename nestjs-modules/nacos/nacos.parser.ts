import { parse } from 'yaml'
import { NacosConfigError } from './nacos.error'

/** 解析 YAML 配置，顶层必须是对象 */
export function parseNacosConfig(content: string): Record<string, unknown> {
  const parsed = parse(content)

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new NacosConfigError('Nacos 配置必须是 YAML 对象')
  }

  return parsed as Record<string, unknown>
}
