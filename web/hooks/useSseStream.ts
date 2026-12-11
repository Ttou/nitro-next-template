import { onBeforeUnmount, watch } from 'vue'
import { useUserStore } from '~web/store'

/** 重连初始间隔 */
const MIN_RETRY_DELAY = 3_000

/** 重连最大间隔 */
const MAX_RETRY_DELAY = 30_000

interface UseSseStreamOptions {
  /** 事件流地址（同源），请求会携带 `Authorization` */
  url: string
  /** 收到服务端推送后触发，调用方需自行重新拉取数据 */
  onEvent: () => void | Promise<void>
  /** 是否需要保持连接；返回 false 时不建立连接（例如当前用户没有对应权限） */
  enabled?: () => boolean
}

/**
 * 通用 SSE 订阅
 *
 * 使用 fetch 读取事件流而非 EventSource，以便复用 `Authorization` 请求头；
 * 服务端只推送「发生了什么」，客户端收到后重新拉取数据，保证多端一致。
 * 令牌变化（续期 / 登出）与 `enabled` 结果变化时会自动断开或重连。
 */
export function useSseStream(options: UseSseStreamOptions) {
  const userStore = useUserStore()

  let controller: AbortController | undefined
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined
  let retryDelay = MIN_RETRY_DELAY
  let disposed = false

  function isEnabled() {
    return options.enabled?.() ?? true
  }

  function clearReconnectTimer() {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer)
      reconnectTimer = undefined
    }
  }

  function scheduleReconnect() {
    if (disposed || reconnectTimer || !userStore.token || !isEnabled()) {
      return
    }

    const delay = retryDelay
    retryDelay = Math.min(retryDelay * 2, MAX_RETRY_DELAY)

    reconnectTimer = setTimeout(() => {
      reconnectTimer = undefined
      void connect()
    }, delay)
  }

  async function connect() {
    if (disposed || !userStore.token || !isEnabled()) {
      return
    }

    clearReconnectTimer()
    controller?.abort()

    const currentController = new AbortController()
    controller = currentController

    let shouldReconnect = false

    try {
      const response = await fetch(options.url, {
        headers: {
          Accept: 'text/event-stream',
          Authorization: `Bearer ${userStore.token}`,
        },
        signal: currentController.signal,
      })

      // 令牌失效时等待其他请求续期，令牌变化后由 watch 重新连接
      if (response.status === 401) {
        return
      }

      if (!response.ok || !response.body) {
        throw new Error(`事件流订阅失败：${response.status}`)
      }

      retryDelay = MIN_RETRY_DELAY

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()

        if (done || disposed) {
          break
        }

        buffer += decoder.decode(value, { stream: true })

        const blocks = buffer.split('\n\n')
        buffer = blocks.pop() ?? ''

        const hasData = blocks.some(block => block
          .split('\n')
          .some(line => line.startsWith('data:')))

        if (hasData) {
          void options.onEvent()
        }
      }
    }
    catch {
      // 网络异常或主动中断，统一按重连处理
    }
    finally {
      if (controller === currentController) {
        controller = undefined
        shouldReconnect = !disposed && !!userStore.token
      }
    }

    if (shouldReconnect) {
      scheduleReconnect()
    }
  }

  function disconnect() {
    clearReconnectTimer()
    controller?.abort()
    controller = undefined
  }

  watch(
    [
      () => userStore.token,
      isEnabled,
    ],
    ([token, enabled]) => {
      if (token && enabled) {
        void connect()
      }
      else {
        disconnect()
      }
    },
    { immediate: true },
  )

  onBeforeUnmount(() => {
    disposed = true
    disconnect()
  })
}
