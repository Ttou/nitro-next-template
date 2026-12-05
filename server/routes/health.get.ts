import { defineHandler, HTTPError } from 'nitro/h3'
import { state } from '~server/container/registry'

/**
 * 存活探针：容器就绪后返回 200，关闭中或已关闭返回 503
 *
 * 放在 `/api` 之外，因此不经过登录校验；编排层据此判断何时可以接入流量。
 */
export default defineHandler(() => {
  if (state.current !== 'ready') {
    throw new HTTPError({
      status: 503,
      message: '服务未就绪',
    })
  }

  return { status: 'ok' }
})
