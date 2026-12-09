/**
 * TS 脚本运行器：注册 @oxc-node/core，并固定使用服务端 tsconfig。
 *
 * tsconfig.server.json 开启了 legacy 装饰器，db 实体才能被正确转换；
 * 同时提供 `~db` / `~server` / `~shared` 等路径别名。
 */
import { env } from 'node:process'
import { fileURLToPath } from 'node:url'

env.OXC_TSCONFIG_PATH ||= fileURLToPath(new URL('../tsconfig.server.json', import.meta.url))

await import('@oxc-node/core/register')
