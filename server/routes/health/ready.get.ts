import { defineHandler, HTTPError } from 'nitro/h3'
import { checkDependencies } from '~server/container/health'
import { state } from '~server/container/registry'

/**
 * 就绪探针：容器就绪且依赖（DB / Redis / 对象存储）全部可用时返回 200，否则 503。
 *
 * 与 `/health`（存活）分开：依赖短暂抖动只应摘流量，不应触发重启；
 * 编排层的健康检查应指向本路由。
 */
export default defineHandler(async () => {
  if (state.current !== 'ready') {
    throw new HTTPError({
      status: 503,
      message: '服务未就绪',
    })
  }

  const failed = await checkDependencies()

  if (failed.length > 0) {
    throw new HTTPError({
      status: 503,
      message: `依赖不可用：${failed.join('、')}`,
    })
  }

  return { status: 'ok' }
})
