import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { APP_ENV, AppEnvEnum } from '~server/enums'

/** dev 读源码目录，prod 读构建产物复制出的 secrets/（相对进程工作目录） */
const keyDir = APP_ENV === AppEnvEnum.DEV
  ? 'resource/secrets'
  : 'secrets'

/** 读取 secrets/ 下的密钥文件，缺失时带上生成指引抛错 */
export function readSecretFile(fileName: string): string {
  const absPath = resolve(join(keyDir, fileName))
  try {
    return readFileSync(absPath, 'utf8')
  }
  catch (err) {
    throw new Error(`读取密钥文件失败：${absPath}，请执行 pnpm gen:secrets`, { cause: err })
  }
}
