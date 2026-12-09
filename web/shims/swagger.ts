/**
 * 浏览器端的 @nestjs/swagger 空实现。
 *
 * 共享 DTO 只用 ApiProperty / ApiPropertyOptional 标注字段：服务端据此生成 OpenAPI，
 * 前端只需要保留 swagger 的字段名元数据，供 validatorFormRules 枚举表单字段，
 * 从而避免把 Nest 运行时打进浏览器包。
 */
const SWAGGER_METADATA = 'swagger/apiModelPropertiesArray'

/** 与 @nestjs/swagger 一致：装饰器把字段名记录到原型元数据，值形如 `:field` */
function createPropertyDecorator(): PropertyDecorator {
  return (target, key) => {
    if (!Reflect.defineMetadata) {
      return
    }

    const existing = Reflect.getMetadata?.(SWAGGER_METADATA, target) as string[] | undefined
    const next = existing ?? []
    next.push(`:${String(key)}`)
    Reflect.defineMetadata(SWAGGER_METADATA, next, target)
  }
}

export const ApiProperty = () => createPropertyDecorator()

export const ApiPropertyOptional = () => createPropertyDecorator()
