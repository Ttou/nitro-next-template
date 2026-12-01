import type { Redis } from 'ioredis'
import type { CaptchaModuleOptions } from './captcha.interface'
import { createCanvas } from '@napi-rs/canvas'
import { Inject, Injectable } from '@nestjs/common'
import { toLower } from 'es-toolkit/compat'
import { generateId, parseMs } from '~shared/utils'
import { CAPTCHA_REDIS, defaultOptions } from './captcha.constant'
import { MODULE_OPTIONS_TOKEN } from './captcha.module-define'

/**
 * 图形验证码服务：生成字符或算式图片并把答案缓存到 Redis，
 * 校验通过后立即删除缓存，避免同一验证码被重复使用
 */
@Injectable()
export class CaptchaService {
  private options: CaptchaModuleOptions

  constructor(
    @Inject(CAPTCHA_REDIS) private redisClient: Redis,
    @Inject(MODULE_OPTIONS_TOKEN) private moduleOptions: CaptchaModuleOptions,
  ) {
    this.options = Object.assign({}, defaultOptions, this.moduleOptions)
  }

  /** 生成 5 位字符验证码图片，返回 captchaId 与 dataURL，答案按模块配置缓存 */
  async image() {
    const canvas = createCanvas(120, 40)
    const ctx = canvas.getContext('2d')

    // 清空画布
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    // 生成随机字符
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
    let captchaValue = ''
    for (let i = 0; i < 5; i++) {
      captchaValue += chars[Math.floor(Math.random() * chars.length)]
    }

    // 设置背景颜色
    ctx.fillStyle = '#f0f0f0'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    // 设置字体样式
    ctx.font = '30px Arial'
    ctx.fillStyle = '#000'

    // 在画布上绘制验证码文本
    ctx.fillText(captchaValue, 10, 35)

    // 添加一些干扰线
    for (let i = 0; i < 5; i++) {
      ctx.strokeStyle = `rgb(${Math.random() * 255}, ${Math.random() * 255}, ${Math.random() * 255})`
      ctx.beginPath()
      ctx.moveTo(Math.random() * canvas.width, Math.random() * canvas.height)
      ctx.lineTo(Math.random() * canvas.width, Math.random() * canvas.height)
      ctx.stroke()
    }

    // 添加一些干扰点
    for (let i = 0; i < 50; i++) {
      ctx.fillStyle = `rgb(${Math.random() * 255}, ${Math.random() * 255}, ${Math.random() * 255})`
      ctx.beginPath()
      ctx.arc(Math.random() * canvas.width, Math.random() * canvas.height, 1, 0, 2 * Math.PI)
      ctx.fill()
    }

    const captchaId = generateId()

    await this.save(captchaId, captchaValue)

    return {
      captchaId,
      captchaImage: canvas.toDataURL('image/png'),
    }
  }

  /** 生成四则运算验证码图片，返回 captchaId 与 dataURL，答案以数字形式缓存 */
  async formula() {
    const canvas = createCanvas(120, 40)
    const ctx = canvas.getContext('2d')

    // 清空画布
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    // 生成随机的数学表达式
    const num1 = Math.floor(Math.random() * 10)
    const num2 = Math.floor(Math.random() * 10)
    const operators = ['+', '-', '*'] as const
    const operator = operators[Math.floor(Math.random() * operators.length)]

    // 计算表达式的结果
    let captchaValue: number
    switch (operator) {
      case '+':
        captchaValue = num1 + num2
        break
      case '-':
        captchaValue = num1 - num2
        break
      case '*':
        captchaValue = num1 * num2
        break
    }

    // 绘制表达式
    const expression = `${num1} ${operator} ${num2} = ?`

    // 设置字体样式
    ctx.font = '20px Arial'
    ctx.fillStyle = '#000'

    // 对每个字符进行形变处理
    let x = 10 // 起始 x 坐标
    for (let i = 0; i < expression.length; i++) {
      const char = expression[i]

      // 随机旋转角度（-15° 到 15°）
      const rotateAngle = (Math.random() * 30 - 15) * Math.PI / 180

      // 随机缩放比例（0.8 到 1.2）
      const scaleX = Math.random() * 0.4 + 0.8
      const scaleY = Math.random() * 0.4 + 0.8

      // 随机 y 偏移（-5 到 5）
      const yOffset = Math.random() * 10 - 5

      // 保存当前画布状态
      ctx.save()

      // 移动并旋转画布
      ctx.translate(x, 30 + yOffset)
      ctx.rotate(rotateAngle)
      ctx.scale(scaleX, scaleY)

      // 绘制字符
      ctx.fillText(char, 0, 0)

      // 恢复画布状态
      ctx.restore()

      // 更新 x 坐标
      x += ctx.measureText(char).width * scaleX + 2 // 增加字符间距
    }

    // 添加一些干扰线
    for (let i = 0; i < 5; i++) {
      ctx.beginPath()
      ctx.moveTo(Math.random() * canvas.width, Math.random() * canvas.height)
      ctx.lineTo(Math.random() * canvas.width, Math.random() * canvas.height)
      ctx.strokeStyle = `rgba(${Math.random() * 255}, ${Math.random() * 255}, ${Math.random() * 255}, 0.5)`
      ctx.stroke()
    }

    // 添加一些随机点
    for (let i = 0; i < 50; i++) {
      ctx.fillStyle = `rgba(${Math.random() * 255}, ${Math.random() * 255}, ${Math.random() * 255}, 0.5)`
      ctx.fillRect(Math.random() * canvas.width, Math.random() * canvas.height, 1, 1)
    }

    const captchaId = generateId()

    await this.save(captchaId, captchaValue)

    return {
      captchaId,
      captchaImage: canvas.toDataURL('image/png'),
    }
  }

  /**
   * 校验验证码：默认忽略大小写，校验通过后删除缓存；
   * 不存在或不匹配返回 false
   */
  async verify(captchaId: string, captchaValue: string | number, caseSensitive = false) {
    const cacheKey = this.getKey(captchaId)
    const cacheCaptchaValue = await this.redisClient.get(cacheKey)

    if (!cacheCaptchaValue) {
      return false
    }

    if (caseSensitive) {
      if (cacheCaptchaValue !== captchaValue) {
        return false
      }
    }
    else {
      if (toLower(`${cacheCaptchaValue}`) !== toLower(`${captchaValue}`)) {
        return false
      }
    }

    await this.redisClient.del(cacheKey)

    return true
  }

  /** 按模块配置的有效期写入答案 */
  private async save(captchaId: string, captchaValue: string | number) {
    const parsedExpire = parseMs('seconds', this.options.expire!)
    await this.redisClient.setex(this.getKey(captchaId), parsedExpire, captchaValue)
  }

  /** 拼接带前缀的完整缓存键 */
  private getKey(captchaId: string) {
    return [this.options.keyPrefix!, captchaId].join(':')
  }
}
