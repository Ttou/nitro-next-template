/**
 * 触发浏览器下载
 *
 * 兼容两种入参：alova 的接口类型声明为 Blob，但 fetch 适配器实际返回原始 Response，
 * 因此这里先按 Response 取出 headers 与 blob。未显式传文件名时从
 * `content-disposition` 解析，解析不到则沿用空名称（由浏览器按 URL 兜底）。
 */
export async function download(res: Blob | Response, fileName?: string) {
  // 接口类型声明为 Blob，fetch 适配器实际返回原始 Response
  let headers: Headers | undefined
  let blob = res as Blob

  if (res instanceof Response) {
    headers = res.headers
    blob = await res.blob()
  }

  const filename = fileName || decodeURIComponent(headers?.get('content-disposition')?.split('=')[1] ?? '')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = filename
  link.click()
  URL.revokeObjectURL(link.href)
}
