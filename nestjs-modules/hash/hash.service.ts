import type { HashModuleOptions } from './hash.interface'
import { Inject, Injectable } from '@nestjs/common'
import { bcrypt, bcryptVerify } from 'hash-wasm'
import { defaultOptions } from './hash.constant'
import { MODULE_OPTIONS_TOKEN } from './hash.module-define'

/**
 * 哈希服务：封装 hash-wasm 的 bcrypt 哈希与校验，
 * 加盐由库内部完成，参数可通过模块配置覆盖
 */
@Injectable()
export class HashService {
  private options: HashModuleOptions

  constructor(
    @Inject(MODULE_OPTIONS_TOKEN) private moduleOptions: HashModuleOptions,
  ) {
    this.options = Object.assign({}, defaultOptions, this.moduleOptions)
  }

  /**
   * 加密
   */
  async bcryptCrypto(value: string) {
    return await bcrypt({
      password: value,
      ...this.options.bcrypt!,
    })
  }

  /**
   * 比较
   */
  get bcryptVerify() {
    return bcryptVerify
  }
}
