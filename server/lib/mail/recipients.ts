/** 单个收件地址统一成数组；可选字段保持 undefined */
export function toRecipients(value: string | string[]): string[]
export function toRecipients(value: string | string[] | undefined): string[] | undefined
export function toRecipients(value: string | string[] | undefined): string[] | undefined {
  if (value === undefined) {
    return undefined
  }

  return Array.isArray(value)
    ? value
    : [value]
}
