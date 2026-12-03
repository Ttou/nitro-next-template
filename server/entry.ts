/**
 * 服务端启动入口：先初始化遥测，再启动 Nest 应用。
 *
 * 遥测需在 AppModule（含 pino 日志配置）加载前注册全局 tracer/meter，
 * 否则启动期日志与首个请求拿不到可用的 trace 上下文。
 */
import { bootstrap } from './main'
import './telemetry/telemetry'

export default await bootstrap()
