import { onBeforeUnmount, watch } from 'vue'
import { useUserStore } from '~web/store'

/** 重连初始间隔 */
const MIN_RETRY_DELAY = 3_000

/** 重连最大间隔 */
const MAX_RETRY_DELAY = 30_000

interface IUseNoticeStreamOptions {
  /** 收到服务端推送的变更信号后触发，调用方需自行重新拉取数据 */
  onNotice: () => void | Promise<void>
}

/**
 * 订阅通知公告变更（SSE）
 *
 * 使用 fetch 读取事件流而非 EventSource，以便复用 `Authorization` 请求头；
 * 服务端只推送变更信号，客户端收到后重新拉取列表，保证数据一致。
 */
export function useNoticeStream(options: IUseNoticeStreamOptions) {
  const userStore = useUserStore()

  let controller: AbortController | undefined
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined
  let retryDelay = MIN_RETRY_DELAY
  let disposed = false

  function clearReconnectTimer() {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer)
      reconnectTimer = undefined
    }
  }

  function scheduleReconnect() {
    if (disposed || reconnectTimer || !userStore.token) {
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
    if (disposed || !userStore.token) {
      return
    }

    clearReconnectTimer()
    controller?.abort()

    const currentController = new AbortController()
    controller = currentController

    let shouldReconnect = false

    try {
      const response = await fetch('/api/current-user/notice-stream', {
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
        throw new Error(`通知订阅失败：${response.status}`)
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
          void options.onNotice()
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

  watch(() => userStore.token, (token) => {
    if (token) {
      void connect()
    }
    else {
      disconnect()
    }
  }, { immediate: true })

  onBeforeUnmount(() => {
    disposed = true
    disconnect()
  })
}
