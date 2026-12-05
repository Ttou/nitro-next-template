import { randomInt } from 'node:crypto'
import { createCanvas } from '@napi-rs/canvas'
import { defineHandler } from 'nitro/h3'
import { resolve } from '~server/container'
import { AppConfigService } from '~server/container/infra/config'
import { RedisClient } from '~server/container/infra/redis'
import { AuthSecurityService, CAPTCHA_TTL_SECONDS } from '~server/container/modules/auth/auth-security'
import { getClientIp } from '~server/lib/client-ip'
import { openAPIResponses } from '~server/lib/openapi'
import { captchaImageResSchema } from '~shared/dtos'
import { generateId } from '~shared/utils'

const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'

/** 随机绘制 5 位字符验证码，答案以 `${appName}:captcha:<id>` 写入 Redis */
function drawCaptcha() {
  const canvas = createCanvas(120, 40)
  const ctx = canvas.getContext('2d')

  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#f0f0f0'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  let captchaValue = ''
  for (let i = 0; i < 5; i++) {
    captchaValue += CHARS[randomInt(CHARS.length)]
  }

  ctx.font = '30px Arial'
  ctx.fillStyle = '#000'
  ctx.fillText(captchaValue, 10, 35)

  for (let i = 0; i < 5; i++) {
    ctx.strokeStyle = `rgb(${Math.random() * 255}, ${Math.random() * 255}, ${Math.random() * 255})`
    ctx.beginPath()
    ctx.moveTo(Math.random() * canvas.width, Math.random() * canvas.height)
    ctx.lineTo(Math.random() * canvas.width, Math.random() * canvas.height)
    ctx.stroke()
  }

  for (let i = 0; i < 50; i++) {
    ctx.fillStyle = `rgb(${Math.random() * 255}, ${Math.random() * 255}, ${Math.random() * 255})`
    ctx.beginPath()
    ctx.arc(Math.random() * canvas.width, Math.random() * canvas.height, 1, 0, 2 * Math.PI)
    ctx.fill()
  }

  return {
    value: captchaValue,
    image: canvas.toDataURL('image/png'),
  }
}

/** 返回验证码图片与标识，答案由登录接口按同一 key 校验 */
export default defineHandler({
  meta: {
    openAPI: {
      operationId: 'Captcha_image',
      tags: ['Captcha'],
      summary: '图形验证码',
      responses: openAPIResponses(captchaImageResSchema()),
    },
  },
  async handler(event) {
    // 出图要跑 canvas 渲染并写 Redis，不限流等于开放免费算力与存储
    await resolve(AuthSecurityService).assertCaptchaRequestAllowed(getClientIp(event))

    const { value, image } = drawCaptcha()
    const captchaId = generateId()

    await resolve(RedisClient).client.setex(
      `${resolve(AppConfigService).value.appName}:captcha:${captchaId}`,
      CAPTCHA_TTL_SECONDS,
      value,
    )

    return {
      captchaId,
      captchaImage: image,
    }
  },
})
