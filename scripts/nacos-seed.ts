import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { argv } from 'node:process'
import { fileURLToPath } from 'node:url'
import { publishNacosConfig, resolveNacosConfigOptions } from '../nestjs-modules/nacos/nacos.client.ts'

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/**
 * 把版本化的 YAML 发布到 Nacos，供本地/新环境初始化配置中心。
 *
 * 用法：`pnpm nacos:seed`（dev）或 `pnpm nacos:seed prod`。
 * 连接参数与运行时一致，读取 `NACOS_*` 环境变量。
 */
async function run() {
  const appEnv = argv[2] === 'prod'
    ? 'prod'
    : 'dev'
  const options = resolveNacosConfigOptions(appEnv)
  const file = resolve(rootDir, 'resource/nacos', options.dataId)
  const content = await readFile(file, 'utf8')

  await publishNacosConfig(options, content)

  console.log(`已发布 ${appEnv} 配置：${options.url} dataId=${options.dataId} group=${options.group} namespace=${options.namespace || 'public'}`)
}

run()
