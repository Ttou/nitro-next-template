import { spawnSync } from 'node:child_process'
import { platform } from 'node:os'
import { argv, exit } from 'node:process'

/**
 * 代码检查脚本：按顺序执行 ESLint 与 Stylelint。
 *
 * 传 `--fix` 自动修复；与 shell 的 `&&` 语义一致，ESLint 失败时不再执行 Stylelint。
 */
function run(command: string, args: string[]): number {
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    // Windows 下 .cmd 可执行文件需要经由 shell 解析
    shell: platform() === 'win32',
  })

  if (result.error) {
    console.error(`执行 ${command} 失败：${result.error.message}`)
    return 1
  }

  return result.status ?? 1
}

const fix = argv.includes('--fix')
const eslintArgs = fix
  ? ['.', '--fix']
  : ['.']
const stylelintArgs = ['web/**/*.{css,vue}', '--allow-empty-input']

if (fix) {
  stylelintArgs.push('--fix')
}

const eslintStatus = run('eslint', eslintArgs)
const status = eslintStatus === 0
  ? run('stylelint', stylelintArgs)
  : eslintStatus

exit(status)
