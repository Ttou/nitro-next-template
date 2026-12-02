import { createAlova } from 'alova'
import adapterFetch from 'alova/fetch'
import { ElMessage } from 'element-plus'
import { omitBy } from 'es-toolkit/compat'
import { useUserStore } from '~web/store'
import { createApis, mountApis, withConfigType } from './createApis'

function isPlainData(data: unknown): data is Record<string, any> {
  return Object.prototype.toString.call(data) === '[object Object]'
}

function omitEmpty(data: Record<string, any>) {
  return omitBy(data, v => v === null || v === undefined || v === '')
}

function showError(message: string, status?: number) {
  ElMessage.error({
    message,
    duration: 1500,
    onClose: () => {
      if (status === 401) {
        const userStore = useUserStore()

        userStore.clear().then(() => {
          location.reload()
        })
      }
    },
  })
}

async function readBody(response: Response) {
  const text = await response.text()

  if (!text) {
    return null
  }

  try {
    return JSON.parse(text)
  }
  catch {
    return text
  }
}

async function parseErrorBody(response: Response) {
  const body = await readBody(response)

  if (typeof body === 'object' && body !== null) {
    return body
  }

  return { message: body || response.statusText }
}

/**
 * 单飞续期：并发请求共用同一次刷新，成功后同步写回 store
 *
 * 令牌为服务端不透明串，前端无法预判过期，只在收到 401 时续期并重放请求
 */
let refreshingToken: Promise<string | null> | null = null

function refreshToken() {
  refreshingToken ??= (async () => {
    const userStore = useUserStore()

    try {
      const response = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: { Authorization: `Bearer ${userStore.token}` },
      })

      if (!response.ok) {
        return null
      }

      const text = (await response.text()).trim()
      const token = text.startsWith('"')
        ? JSON.parse(text)
        : text

      if (!token) {
        return null
      }

      userStore.setToken(token)

      return token
    }
    catch {
      return null
    }
    finally {
      refreshingToken = null
    }
  })()

  return refreshingToken
}

function isAuthUrl(method: { url?: string }) {
  return !!method.url?.includes('/api/auth/')
}

export const alovaInstance = createAlova({
  baseURL: '',
  requestAdapter: adapterFetch(),
  cacheFor: null,
  beforeRequest: (method) => {
    const userStore = useUserStore()

    if (userStore.token) {
      method.config.headers.Authorization = `Bearer ${userStore.token}`
    }

    if (!method.config.keepEmpty) {
      if (isPlainData(method.config.params)) {
        method.config.params = omitEmpty(method.config.params)
      }
      if (isPlainData(method.data)) {
        method.data = omitEmpty(method.data)
      }
    }
  },
  responded: {
    onSuccess: async (response, method) => {
      if (!response.ok) {
        const retried = (method.config as any).__xltRetried

        if (response.status === 401 && !retried && !isAuthUrl(method) && useUserStore().token) {
          const token = await refreshToken()

          if (token) {
            (method.config as any).__xltRetried = true
            method.config.headers.Authorization = `Bearer ${token}`

            return method.send()
          }
        }

        const data = await parseErrorBody(response)
        const message = data.message || response.statusText

        showError(message, data.status ?? response.status)
        throw new Error(message)
      }

      if (method.config.responseType === 'blob') {
        return response
      }

      return readBody(response)
    },
    onError: (error) => {
      if (error instanceof Error) {
        showError(error.message)
      }
      else {
        showError('网络错误')
      }

      throw error
    },
  },
})

export const $$userConfigMap = withConfigType({})

const Apis = createApis(alovaInstance, $$userConfigMap)

mountApis(Apis)

export default Apis
