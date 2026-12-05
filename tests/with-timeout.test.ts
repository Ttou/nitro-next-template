import { describe, expect, it } from 'vitest'
import { withTimeout } from '~server/lib/with-timeout'

describe('withTimeout', () => {
  it('在预算内完成时返回原结果', async () => {
    await expect(withTimeout(Promise.resolve('ok'), 50, '测试')).resolves.toBe('ok')
  })

  it('超时后以带标签的错误拒绝', async () => {
    await expect(withTimeout(new Promise(() => {}), 5, '测试')).rejects.toThrow('测试超时（5ms）')
  })

  it('超时时中止传入的 AbortSignal', async () => {
    const controller = new AbortController()

    await expect(withTimeout(new Promise(() => {}), 5, '测试', controller)).rejects.toThrow()
    expect(controller.signal.aborted).toBe(true)
    expect(controller.signal.reason).toBeInstanceOf(Error)
  })
})
