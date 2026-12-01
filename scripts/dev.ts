import { exec, spawn } from 'node:child_process'
import { platform } from 'node:os'
import { env, exit } from 'node:process'

/**
 * 开发环境启动脚本：以 APP_ENV=dev 调起 vite。
 *
 * Windows PowerShell 下先切到 UTF-8 代码页，避免终端中文输出乱码。
 */
async function run() {
  const isWindows = platform() === 'win32'
  const isPowerShell = env.PSModulePath !== undefined

  if (isWindows && isPowerShell) {
    await new Promise<void>((resolve) => {
      exec('chcp 65001', () => resolve())
    })
  }

  const child = spawn('cross-env APP_ENV=dev vite', [], {
    stdio: 'inherit',
    shell: true,
  })

  child.on('error', (err) => {
    console.error('Failed to start dev server:', err)
    exit(1)
  })
}

run()
