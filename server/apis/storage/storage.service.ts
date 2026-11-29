import type { FindStorageFilePageReqDto, RemoveReqDto, StorageUploadQueryDto } from '~shared/dtos'
import type { StoredUpload } from '@nestjs/storage'
import { serialize } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common'
import { SysStorageFileEntity, SysUserEntity } from '~db/entities'
import { s3Disk } from '~server/configs'
import { ContextService } from '~server/context'
import { ErrorEnum } from '~server/enums'
import { PermissionEnum, StorageVisibilityEnum } from '~shared/enums'

/** 私密文件签名地址有效期（秒） */
const SIGNED_URL_EXPIRES_IN = 300

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name)

  constructor(
    private em: EntityManager,
    private contextService: ContextService,
  ) {}

  async upload(file: StoredUpload, dto: StorageUploadQueryDto) {
    const record = this.em.create(SysStorageFileEntity, {
      key: file.key,
      visibility: dto.visibility,
      biz: dto.biz,
      originalName: file.originalname,
      contentType: file.contentType,
      size: file.size,
      ownerId: this.contextService.getCurrentUser().id,
    })
    this.contextService.bindCurrentUserToEntity(record, 'create')

    try {
      await this.em.persist(record).flush()
    }
    catch (error) {
      // 记录写入失败时回收已落盘的对象，避免孤儿文件
      await s3Disk.delete(file.key).catch(() => {})
      throw error
    }

    return {
      id: record.id,
      key: record.key,
      visibility: record.visibility,
      url: record.visibility === StorageVisibilityEnum.PUBLIC
        ? s3Disk.url(record.key)
        : null,
    }
  }

  async findPage(dto: FindStorageFilePageReqDto) {
    const { page, pageSize, ...rest } = dto

    const [data, total] = await this.em.findAndCount(SysStorageFileEntity, {
      $and: [
        {
          originalName: rest.originalName
            ? { $like: `%${rest.originalName}%` }
            : {},
        },
        {
          biz: rest.biz
            ? { $eq: rest.biz }
            : {},
        },
        {
          visibility: rest.visibility
            ? { $eq: rest.visibility }
            : {},
        },
        {
          createdAt: rest.beginTime
            ? { $gte: rest.beginTime, $lte: rest.endTime }
            : {},
        },
      ],
    }, {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      orderBy: { createdAt: 'desc' },
    })

    const ownerIds = [...new Set(data.map(item => item.ownerId))]
    const owners = ownerIds.length
      ? await this.em.find(SysUserEntity, { id: { $in: ownerIds } })
      : []
    const ownerNameMap = new Map(owners.map(owner => [owner.id, owner.userName]))

    return {
      page,
      pageSize,
      total,
      data: data.map(item => ({
        ...serialize(item),
        ownerName: ownerNameMap.get(item.ownerId) ?? null,
      })),
    }
  }

  async remove(dto: RemoveReqDto) {
    const records = await this.em.find(SysStorageFileEntity, {
      id: { $in: dto.ids },
    })

    if (!records.length) {
      return
    }

    await this.em.nativeDelete(SysStorageFileEntity, {
      id: { $in: dto.ids },
    })

    try {
      await s3Disk.delete(records.map(record => record.key))
    }
    catch (error) {
      // 记录已删除，残留对象由孤儿清理任务兜底
      this.logger.warn(`删除存储对象失败：${(error as Error).message}`)
    }
  }

  async getFileUrl(id: string) {
    const record = await this.em.findOne(SysStorageFileEntity, {
      id: { $eq: id },
    })

    if (!record) {
      throw new NotFoundException(ErrorEnum.label(ErrorEnum.STORAGE_FILE_NOT_FOUND_ERROR))
    }

    if (record.visibility === StorageVisibilityEnum.PUBLIC) {
      return {
        url: s3Disk.url(record.key),
        expiresIn: null,
      }
    }

    const currentUser = this.contextService.getCurrentUser()
    const canManage = currentUser.permissions?.includes(PermissionEnum.SYSTEM_STORAGE_FIND_PAGE)

    if (record.ownerId !== currentUser.id && !canManage) {
      throw new ForbiddenException(ErrorEnum.label(ErrorEnum.FORBIDDEN_ERROR))
    }

    const inline = record.contentType.startsWith('image/') || record.contentType === 'application/pdf'
    const url = await s3Disk.signedUrl(record.key, {
      expiresIn: `${SIGNED_URL_EXPIRES_IN}s`,
      disposition: inline ? 'inline' : 'attachment',
      filename: record.originalName,
    })

    return { url, expiresIn: SIGNED_URL_EXPIRES_IN }
  }
}
