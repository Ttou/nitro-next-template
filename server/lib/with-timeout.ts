/**
 * 给 Promise 加超时预算。
 *
 * 超时后可选中止 `signal`，让仍在建连的组件主动关闭已创建的资源；
 * 只 `Promise.race` 而不 abort 的话，超时的任务仍会在后台继续执行。
 */
export function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string,
  signal?: AbortController,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => {
        signal?.abort(new Error(`${label}超时（${timeoutMs}ms）`))
        reject(new Error(`${label}超时（${timeoutMs}ms）`))
      },
      timeoutMs,
    )
  })

  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}
