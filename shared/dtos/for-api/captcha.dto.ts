import { ApiProperty } from '@nestjs/swagger'

/**
 * 图形验证码响应传输对象
 */
export class CaptchaImageResDto {
  @ApiProperty({ description: '验证码ID', example: '' })
  captchaId!: string

  @ApiProperty({ description: '验证码图片', example: '' })
  captchaImage!: string
}
