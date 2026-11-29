import type { UpdateCurrentUserPasswordReqDto, UpdateCurrentUserProfileReqDto, VerifyCurrentUserPasswordReqDto } from '~shared/dtos'
import { wrap } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysUserEntity } from '~db/entities'
import { HashService } from '~nestjs-modules/hash'
import { ContextService } from '~server/context'
import { ErrorEnum } from '~server/enums'

@Injectable()
export class CurrentUserService {
  constructor(
    private hashService: HashService,
    private contextService: ContextService,
    private em: EntityManager,
  ) {}

  async getInfo() {
    const currentUser = this.contextService.getCurrentUser()

    const userInfo = await this.em.findOne(SysUserEntity, {
      userName: { $eq: currentUser.userName },
    }, {
      populate: ['roles.menus', 'depts'],
      exclude: ['password'],
    })

    return userInfo
  }

  async getProfile() {
    const currentUser = this.contextService.getCurrentUser()

    const userProfile = await this.em.findOne(SysUserEntity, {
      id: { $eq: currentUser.id },
    }, {
      exclude: ['password'],
    })

    return userProfile
  }

  async updateProfile(data: UpdateCurrentUserProfileReqDto) {
    const currentUser = this.contextService.getCurrentUser()

    const oldRecord = await this.em.findOne(SysUserEntity, {
      id: { $eq: currentUser.id },
    })

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
    }

    wrap(oldRecord).assign({ ...data })

    await this.em.flush()
  }

  async updatePassword(data: UpdateCurrentUserPasswordReqDto) {
    const currentUser = this.contextService.getCurrentUser()
    const { oldPassword, newPassword } = data

    const oldRecord = await this.em.findOne(SysUserEntity, {
      $and: [
        {
          id: { $eq: currentUser.id },
        },
        {
          userName: { $eq: currentUser.userName },
        },
      ],
    })

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
    }

    const isMatch = await this.hashService.bcryptVerify({
      password: oldPassword,
      hash: oldRecord.password,
    })

    if (!isMatch) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.PASSWORD_NOT_MATCH_ERROR))
    }

    const password = await this.hashService.bcryptCrypto(newPassword)

    wrap(oldRecord).assign({ password })

    await this.em.persist(oldRecord).flush()
  }

  async verifyPassword(data: VerifyCurrentUserPasswordReqDto) {
    const currentUser = this.contextService.getCurrentUser()

    const oldRecord = await this.em.findOne(SysUserEntity, {
      id: { $eq: currentUser.id },
    })

    if (!oldRecord) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.USER_NOT_FOUND_ERROR))
    }

    const isMatch = await this.hashService.bcryptVerify({
      password: data.password,
      hash: oldRecord.password,
    })

    if (!isMatch) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.PASSWORD_NOT_MATCH_ERROR))
    }
  }
}
