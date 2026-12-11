import { useSseStream } from './useSseStream'

interface UseNoticeStreamOptions {
  /** 收到服务端推送的变更信号后触发，调用方需自行重新拉取数据 */
  onNotice: () => void | Promise<void>
}

/**
 * 订阅通知公告变更（SSE）
 *
 * 地址固定为 `current-user/notice-stream`，连接与重连逻辑见 `useSseStream`。
 */
export function useNoticeStream(options: UseNoticeStreamOptions) {
  useSseStream({
    url: '/api/current-user/notice-stream',
    onEvent: options.onNotice,
  })
}
