import { spawnSync } from 'node:child_process'
import { argv, exit } from 'node:process'

/**
 * 代码检查脚本：依次执行 ESLint 与 Stylelint。
 *
 * 用法：
 * - `pnpm lint`         只检查，不修改文件
 * - `pnpm lint:fix`     自动修复可修复的问题
 */
function run() {
  const fix = argv.includes('--fix')
  const suffix = fix ? ' --fix' : ''

  const commands = [
    `eslint .${suffix}`,
    `stylelint "web/**/*.{css,vue}"${suffix} --allow-empty-input`,
  ]

  for (const command of commands) {
    const result = spawnSync(command, { stdio: 'inherit', shell: true })

    if (result.error) {
      console.error(`执行失败：${command}`, result.error)
      exit(1)
    }

    if (result.status !== 0) {
      exit(result.status ?? 1)
    }
  }
}

run()
