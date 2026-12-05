import { describe, expect, it } from 'vitest'
import { collectComponents } from '~server/container'

/**
 * 容器组件元数据：key 缺失 / 重复与 order 非法无法在编译期拦住，
 * 只在启动期校验。这里提前在单测里兜住，避免等到起服务才发现。
 */
describe('容器组件元数据', () => {
  const components = collectComponents()

  it('至少收集到一个组件', () => {
    expect(components.length).toBeGreaterThan(0)
  })

  it('注册名唯一', () => {
    const keys = components.map(Type => Type.key)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('order 为非负有限数', () => {
    for (const Type of components) {
      expect(Type.key).toBeTruthy()
      expect(Number.isFinite(Type.order)).toBe(true)
      expect(Type.order).toBeGreaterThanOrEqual(0)
    }
  })

  it('按 order 升序返回', () => {
    const orders = components.map(Type => Type.order ?? 0)
    expect(orders).toEqual([...orders].sort((a, b) => a - b))
  })
})
