/** @type {import('stylelint').Config} */
export default {
  extends: ['stylelint-config-standard', 'stylelint-config-clean-order'],
  overrides: [
    {
      files: ['**/*.html', '**/*.vue'],
      customSyntax: 'postcss-html',
    },
  ],
  rules: {
    // 项目统一使用 BEM 命名，默认 kebab-case 规则会把 `__` / `--` 误判为非法
    'selector-class-pattern': null,
    // Vue 单文件组件编译期伪类
    'selector-pseudo-class-no-unknown': [
      true,
      {
        ignorePseudoClasses: ['deep', 'global', 'slotted'],
      },
    ],
  },
  ignoreFiles: ['dist', 'node_modules'],
}
