import type { StoredUpload } from '@nestjs/storage'
import type { FindStorageFilePageReqDto, RemoveReqDto, StorageUploadQueryDto } from '~shared/dtos'
import type { IStorageBizEnum, IStorageVisibilityEnum } from '~shared/enums'
import { serialize } from '@mikro-orm/core'
import { EntityManager } from '@mikro-orm/mysql'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common'
import { SysStorageFileEntity, SysUserEntity } from '~db/entities'
import { s3Disk } from '~server/configs'
import { buildStorageKey } from '~server/constants'
import { ErrorEnum } from '~server/enums'
import { ContextService } from '~server/modules/context'
import { PermissionEnum, StorageVisibilityEnum } from '~shared/enums'
import { generateId } from '~shared/utils'

/** 私密文件签名地址有效期（秒） */
const SIGNED_URL_EXPIRES_IN = 300

/** 图片压缩后的最长边（像素） */
const IMAGE_MAX_EDGE = 1920

/** WebP 编码质量 */
const IMAGE_QUALITY = 82

/** 可压缩的图片类型：GIF / AVIF / HEIC 交给原文件，避免丢失动画或解码失败 */
const COMPRESSIBLE_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

interface UploadRecord {
  key: string
  originalName: string
  contentType: string
  size: number
  visibility: IStorageVisibilityEnum
  biz: IStorageBizEnum
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name)

  constructor(
    private em: EntityManager,
    private contextService: ContextService,
  ) {}

  async upload(file: StoredUpload, dto: StorageUploadQueryDto) {
    const normalized = dto.compress
      ? await this.compressImage(file, dto)
      : file

    return await this.registerUpload({
      key: normalized.key,
      originalName: file.originalname,
      contentType: normalized.contentType,
      size: normalized.size,
      visibility: dto.visibility,
      biz: dto.biz,
    })
  }

  /**
   * 登记已落盘对象
   *
   * 单文件上传与分片合并共用；数据库写入失败时回收对象，避免孤儿文件。
   */
  async registerUpload(file: UploadRecord) {
    const record = this.em.create(SysStorageFileEntity, {
      key: file.key,
      visibility: file.visibility,
      biz: file.biz,
      originalName: file.originalName,
      contentType: file.contentType,
      size: file.size,
      ownerId: this.contextService.getCurrentUser().id,
    })
    this.contextService.bindCurrentUserToEntity(record, 'create')

    try {
      await this.em.persist(record).flush()
    }
    catch (error) {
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

  /**
   * 压缩图片：最长边限制在 1920，需要时等比缩小并统一转 WebP
   *
   * 压缩后体积未变小则保留原文件，避免小图反而变大。
   */
  private async compressImage(file: StoredUpload, dto: StorageUploadQueryDto) {
    if (!COMPRESSIBLE_IMAGE_TYPES.has(file.contentType)) {
      return file
    }

    try {
      const source = await s3Disk.getBuffer(file.key)
      const image = await loadImage(source)
      const scale = Math.min(1, IMAGE_MAX_EDGE / Math.max(image.width, image.height))
      const width = Math.max(1, Math.round(image.width * scale))
      const height = Math.max(1, Math.round(image.height * scale))

      const canvas = createCanvas(width, height)
      canvas.getContext('2d').drawImage(image, 0, 0, width, height)

      const compressed = canvas.toBuffer('image/webp', IMAGE_QUALITY)

      if (compressed.length >= source.length) {
        return file
      }

      const key = buildStorageKey(dto.visibility, dto.biz, generateId(), '.webp')
      await s3Disk.put(key, compressed, { contentType: 'image/webp' })
      await s3Disk.delete(file.key).catch(() => {})

      return {
        ...file,
        key,
        size: compressed.length,
        contentType: 'image/webp',
      }
    }
    catch (error) {
      // 解码失败时保留原文件，不因压缩能力导致上传失败
      this.logger.warn(`图片压缩失败，保留原文件：${(error as Error).message}`)
      return file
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

    const ownerIds = [
      ...new Set(data.map(item => item.ownerId)),
    ]
    const owners = ownerIds.length > 0
      ? await this.em.find(SysUserEntity, {
          id: { $in: ownerIds },
        })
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
