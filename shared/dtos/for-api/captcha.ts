import { z } from 'zod'
import { defineSchema, lazySchema } from '~shared/utils'

/**
 * 图形验证码响应传输对象
 */
export const captchaImageResSchema = lazySchema(() => defineSchema(z.object({
  captchaId: z.string().describe('验证码ID').meta({ example: '' }),
  captchaImage: z.string().describe('验证码图片').meta({ example: '' }),
}), { id: 'ICaptchaImageResDto' }))

export type ICaptchaImageResDto = z.infer<ReturnType<typeof captchaImageResSchema>>
