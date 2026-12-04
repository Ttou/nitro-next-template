import type { InfraProvider } from './registry'

const modules = import.meta.glob<Record<string, unknown>>(
  ['./*.ts', '!./providers.ts'],
  { eager: true },
)

function isProvider(value: unknown): value is InfraProvider<any> {
  return typeof value === 'object'
    && value !== null
    && 'name' in value
    && typeof (value as { create?: unknown }).create === 'function'
}

/** 按 `*Provider` 导出约定收集 infra 下全部组件，新增组件无需集中登记 */
export function collectProviders(): InfraProvider<any>[] {
  return Object.values(modules)
    .flatMap(module => Object.entries(module))
    .filter(([name, value]) => name.endsWith('Provider') && isProvider(value))
    .map(([, value]) => value as InfraProvider<any>)
}
