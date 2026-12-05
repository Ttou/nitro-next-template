import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { APP_ENV, AppEnvEnum } from '~server/core/constants/enums'

/** dev 读源码目录，prod 读构建产物复制出的 secrets/（相对进程工作目录） */
const keyDir = APP_ENV === AppEnvEnum.DEV
  ? 'resource/secrets'
  : 'secrets'

/**
 * 密钥内容进程内缓存
 *
 * 登录解密等路径每次请求都会读私钥，同步读盘会阻塞事件循环；
 * 密钥在进程生命周期内不变，读一次即可。
 */
const secretCache = new Map<string, string>()

/** 读取 secrets/ 下的密钥文件，缺失时带上生成指引抛错 */
export function readSecretFile(fileName: string): string {
  const cached = secretCache.get(fileName)

  if (cached !== undefined) {
    return cached
  }

  const absPath = resolve(join(keyDir, fileName))

  try {
    const content = readFileSync(absPath, 'utf8')
    secretCache.set(fileName, content)
    return content
  }
  catch (err) {
    throw new Error(`读取密钥文件失败：${absPath}，请执行 pnpm gen:secrets`, { cause: err })
  }
}
