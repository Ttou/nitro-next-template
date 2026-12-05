/**
 * 文件记录服务：登记、查询、删除、访问地址签发，以及图片压缩与裁剪。
 */
import type { SysStorageFile } from '~db/schema'
import type { Database } from '~server/core/database'
import type { RequestContext } from '~server/modules/auth/request-context'
import type { FindStorageFilePageReqDto, RemoveReqDto, StorageImageCropReqDto, StorageUploadQueryDto } from '~shared/dtos'
import type { IStorageBizEnum, IStorageVisibilityEnum } from '~shared/enums'
import { createHash } from 'node:crypto'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { and, count, desc, eq, gte, inArray, like, lte } from 'drizzle-orm'
import { HTTPError } from 'nitro/h3'
import { sysStorageFile, sysUser } from '~db/schema'
import { Component } from '~server/container/component'
import { buildStorageKey } from '~server/core/constants'
import { ErrorEnum } from '~server/core/constants/enums'
import { parseFilterTime } from '~server/lib/date-range'
import { probeImageSize } from '~server/lib/image-size'
import { publicObjectUrl, SIGNED_URL_EXPIRES_IN, signedGetUrl } from '~server/lib/s3'
import { deleteObjects, getObjectBuffer, putObject } from '~server/lib/s3/object'
import { PermissionEnum, StorageVisibilityEnum } from '~shared/enums'
import { generateId } from '~shared/utils'

/** 图片压缩后的最长边（像素） */
const IMAGE_MAX_EDGE = 1920

/** WebP 编码质量 */
const IMAGE_QUALITY = 82

/**
 * 解码后的像素上限。
 *
 * 请求体限制只约束压缩后的字节数，一张 20MB 的 PNG 仍可能解出数百兆像素；
 * 40MP 的 RGBA 缓冲约 160MB，超过即拒绝处理，避免主线程内存尖峰。
 */
const MAX_IMAGE_PIXELS = 40_000_000

/**
 * 可压缩的图片类型
 *
 * AVIF / HEIC 解码依赖运行时的编解码支持，解码失败时保留原文件；
 * GIF 可能包含动画，不参与压缩。
 */
const COMPRESSIBLE_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/heic',
])

/** 可在浏览器内联预览的类型 */
const INLINE_PREVIEW_TYPES = new Set([
  'application/pdf',
])

/** 像素数是否超出上限，解码前后共用同一套判定 */
function exceedsPixelLimit(size: { width: number, height: number }): boolean {
  return size.width * size.height > MAX_IMAGE_PIXELS
}

export interface UploadRecord {
  key: string
  originalName: string
  contentType: string
  size: number
  visibility: IStorageVisibilityEnum
  biz: IStorageBizEnum
  /** 文件内容 SHA-256，压缩后的文件不记录原始哈希 */
  hash?: string | null
}

export interface UploadSource {
  key: string
  contentType: string
  size: number
}

/** 文件记录：登记、查询、删除、访问地址签发与图片处理 */
export class StorageFileService extends Component<{ db: Database, requestContext: RequestContext }> {
  static override readonly key = 'storageFile'
  static override readonly order = 200

  /** 登记已落盘的单文件，按需压缩图片 */
  async uploadStoredFile(file: UploadSource & { originalName: string }, dto: StorageUploadQueryDto) {
    const normalized = dto.compress
      ? await this.compressImage(file, dto.visibility, dto.biz)
      : file

    return await this.registerUpload({
      key: normalized.key,
      originalName: file.originalName,
      contentType: normalized.contentType,
      size: normalized.size,
      visibility: dto.visibility,
      biz: dto.biz,
    })
  }

  /**
   * 查找可秒传的已有文件
   *
   * 仅复用同一用户、同可见性、同业务类型的对象，避免跨权限共享对象。
   */
  async findReusableFile(params: {
    hash: string
    size: number
    visibility: IStorageVisibilityEnum
    biz: IStorageBizEnum
    ownerId: string
  }) {
    const [record] = await this.deps.db.client
      .select()
      .from(sysStorageFile)
      .where(and(
        eq(sysStorageFile.hash, params.hash),
        eq(sysStorageFile.size, params.size),
        eq(sysStorageFile.visibility, params.visibility),
        eq(sysStorageFile.biz, params.biz),
        eq(sysStorageFile.ownerId, params.ownerId),
      ))
      .orderBy(desc(sysStorageFile.createdAt))
      .limit(1)

    return record
  }

  /** 文件记录转上传响应 */
  toUploadResult(record: Pick<SysStorageFile, 'id' | 'key' | 'visibility'>) {
    return {
      id: record.id,
      key: record.key,
      visibility: record.visibility,
      url: record.visibility === StorageVisibilityEnum.PUBLIC
        ? publicObjectUrl(record.key)
        : null,
    }
  }

  /**
   * 登记已落盘对象
   *
   * 单文件上传与分片合并共用；数据库写入失败时回收对象，避免孤儿文件。
   */
  async registerUpload(file: UploadRecord) {
    const currentUser = this.deps.requestContext.requireCurrentUser()
    const record = {
      id: generateId(),
      key: file.key,
      visibility: file.visibility,
      biz: file.biz,
      originalName: file.originalName,
      contentType: file.contentType,
      size: file.size,
      ownerId: currentUser.id,
      hash: file.hash ?? null,
      createBy: currentUser.userName,
    }

    try {
      await this.deps.db.client.insert(sysStorageFile).values(record)
    }
    catch (error) {
      await deleteObjects(file.key).catch(() => {})
      throw error
    }

    return this.toUploadResult(record)
  }

  /**
   * 压缩图片：最长边限制在 1920，需要时等比缩小并统一转 WebP
   *
   * 压缩后体积未变小则保留原文件，避免小图反而变大；解码失败同样保留原文件。
   * 超大图在解码前按文件头拦截，探测不到的格式解码后再校验一次。
   */
  async compressImage(file: UploadSource, visibility: IStorageVisibilityEnum, biz: IStorageBizEnum): Promise<UploadSource> {
    if (!COMPRESSIBLE_IMAGE_TYPES.has(file.contentType)) {
      return file
    }

    try {
      const source = await getObjectBuffer(file.key)

      // 解码前按文件头拦掉超大图：像素数与压缩后的字节数无关，等到解码就晚了
      const probed = probeImageSize(source)

      if (probed && exceedsPixelLimit(probed)) {
        this.logger.warn(`图片像素数超限（${probed.width}×${probed.height}），保留原文件不压缩`)
        return file
      }

      const image = await loadImage(source)

      // AVIF / HEIC 等格式探测不到头部，解码后补一次校验
      if (exceedsPixelLimit(image)) {
        this.logger.warn(`图片像素数超限（${image.width}×${image.height}），保留原文件不压缩`)
        return file
      }

      const scale = Math.min(1, IMAGE_MAX_EDGE / Math.max(image.width, image.height))
      const width = Math.max(1, Math.round(image.width * scale))
      const height = Math.max(1, Math.round(image.height * scale))

      const canvas = createCanvas(width, height)
      canvas.getContext('2d').drawImage(image, 0, 0, width, height)

      const compressed = canvas.toBuffer('image/webp', IMAGE_QUALITY)

      if (compressed.length >= source.length) {
        return file
      }

      const key = buildStorageKey(visibility, biz, generateId(), '.webp')
      await putObject(key, compressed, 'image/webp')
      await deleteObjects(file.key).catch(() => {})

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

  /** 分页查询文件，附带上传者名称与预览 / 缩略图地址 */
  async findPage(dto: FindStorageFilePageReqDto) {
    const { page, pageSize, ...remainingFields } = dto
    const db = this.deps.db.client

    const where = and(
      remainingFields.originalName
        ? like(sysStorageFile.originalName, `%${remainingFields.originalName}%`)
        : undefined,
      remainingFields.biz
        ? eq(sysStorageFile.biz, remainingFields.biz)
        : undefined,
      remainingFields.visibility
        ? eq(sysStorageFile.visibility, remainingFields.visibility)
        : undefined,
      remainingFields.beginTime
        ? and(gte(sysStorageFile.createdAt, parseFilterTime(remainingFields.beginTime, 'begin')), remainingFields.endTime
            ? lte(sysStorageFile.createdAt, parseFilterTime(remainingFields.endTime, 'end'))
            : undefined)
        : undefined,
    )

    const [data, [totalRow]] = await Promise.all([
      db
        .select()
        .from(sysStorageFile)
        .where(where)
        .orderBy(desc(sysStorageFile.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db
        .select({
          value: count(),
        })
        .from(sysStorageFile)
        .where(where),
    ])

    const ownerIds = [
      ...new Set(data.map(item => item.ownerId)),
    ]
    const owners = ownerIds.length > 0
      ? await db
          .select({
            id: sysUser.id,
            userName: sysUser.userName,
          })
          .from(sysUser)
          .where(inArray(sysUser.id, ownerIds))
      : []
    const ownerNameMap = new Map(owners.map(owner => [owner.id, owner.userName]))

    return {
      page,
      pageSize,
      total: totalRow?.value ?? 0,
      data: await Promise.all(data.map(async (item) => {
        return {
          ...item,
          ownerName: ownerNameMap.get(item.ownerId) ?? null,
          url: await this.#buildAccessUrl(item).catch(() => null),
        }
      })),
    }
  }

  /** 删除文件记录与对应对象，对象删除失败由孤儿清理兜底 */
  async removeFiles(dto: RemoveReqDto) {
    const db = this.deps.db.client
    const records = await db
      .select({
        id: sysStorageFile.id,
        key: sysStorageFile.key,
        ownerId: sysStorageFile.ownerId,
      })
      .from(sysStorageFile)
      .where(inArray(sysStorageFile.id, dto.ids))

    if (!records.length) {
      return
    }

    // 与单文件访问一致：没有文件管理权限时只能删除自己上传的文件
    this.#assertCanManageAll(records)

    await db
      .delete(sysStorageFile)
      .where(inArray(sysStorageFile.id, dto.ids))

    try {
      await deleteObjects(records.map(record => record.key))
    }
    catch (error) {
      // 记录已删除，残留对象由孤儿清理任务兜底
      this.logger.warn(`删除存储对象失败：${(error as Error).message}`)
    }
  }

  /** 获取文件访问地址，公开文件直连，私密文件校验归属后签发临时地址 */
  async getUrl(id: string, download = false) {
    const [record] = await this.deps.db.client
      .select()
      .from(sysStorageFile)
      .where(eq(sysStorageFile.id, id))
      .limit(1)

    if (!record) {
      throw new HTTPError({
        status: 404,
        message: ErrorEnum.label(ErrorEnum.STORAGE_FILE_NOT_FOUND_ERROR),
      })
    }

    if (record.visibility === StorageVisibilityEnum.PUBLIC) {
      if (!download) {
        return {
          url: publicObjectUrl(record.key),
          expiresIn: null,
        }
      }

      const url = await signedGetUrl(record.key, {
        disposition: 'attachment',
        filename: record.originalName,
      })

      return { url, expiresIn: SIGNED_URL_EXPIRES_IN }
    }

    this.#assertCanAccess(record)

    const url = await signedGetUrl(record.key, {
      disposition: download
        ? 'attachment'
        : this.#canPreviewInline(record.contentType)
          ? 'inline'
          : 'attachment',
      filename: record.originalName,
    })

    return { url, expiresIn: SIGNED_URL_EXPIRES_IN }
  }

  /**
   * 服务端裁剪图片
   *
   * 裁剪结果统一编码为 WebP 并登记为新文件，原文件保留。
   */
  async cropImage(id: string, rect: StorageImageCropReqDto) {
    const [record] = await this.deps.db.client
      .select()
      .from(sysStorageFile)
      .where(eq(sysStorageFile.id, id))
      .limit(1)

    if (!record) {
      throw new HTTPError({
        status: 404,
        message: ErrorEnum.label(ErrorEnum.STORAGE_FILE_NOT_FOUND_ERROR),
      })
    }

    this.#assertCanAccess(record)

    if (!record.contentType.startsWith('image/')) {
      throw new HTTPError({
        status: 400,
        message: '仅支持裁剪图片文件',
      })
    }

    const source = await getObjectBuffer(record.key)

    // 解码前按文件头拦掉超大图，避免解码炸弹
    const probed = probeImageSize(source)

    if (probed && exceedsPixelLimit(probed)) {
      throw new HTTPError({
        status: 400,
        message: `图片像素数超出上限（最大 ${MAX_IMAGE_PIXELS / 1_000_000}MP）`,
      })
    }

    const image = await loadImage(source).catch(() => {
      throw new HTTPError({
        status: 400,
        message: '图片解码失败，无法裁剪',
      })
    })

    if (exceedsPixelLimit(image)) {
      throw new HTTPError({
        status: 400,
        message: `图片像素数超出上限（最大 ${MAX_IMAGE_PIXELS / 1_000_000}MP）`,
      })
    }

    if (rect.x + rect.width > image.width || rect.y + rect.height > image.height) {
      throw new HTTPError({
        status: 400,
        message: `裁剪区域超出图片范围（${image.width}×${image.height}）`,
      })
    }

    const canvas = createCanvas(rect.width, rect.height)
    canvas.getContext('2d').drawImage(
      image,
      rect.x,
      rect.y,
      rect.width,
      rect.height,
      0,
      0,
      rect.width,
      rect.height,
    )

    const cropped = canvas.toBuffer('image/webp', IMAGE_QUALITY)
    const key = buildStorageKey(record.visibility, record.biz, generateId(), '.webp')
    await putObject(key, cropped, 'image/webp')

    return await this.registerUpload({
      key,
      originalName: record.originalName,
      contentType: 'image/webp',
      size: cropped.length,
      visibility: record.visibility,
      biz: record.biz,
      hash: createHash('sha256').update(cropped).digest('hex'),
    })
  }

  /** 按可见性生成预览 / 缩略图地址 */
  async #buildAccessUrl(record: SysStorageFile) {
    if (record.visibility === StorageVisibilityEnum.PUBLIC) {
      return publicObjectUrl(record.key)
    }

    return await signedGetUrl(record.key, {
      disposition: this.#canPreviewInline(record.contentType)
        ? 'inline'
        : 'attachment',
      filename: record.originalName,
    })
  }

  /** 图片与 PDF 允许浏览器内联打开，其余类型按附件下载 */
  #canPreviewInline(contentType: string) {
    return contentType.startsWith('image/') || INLINE_PREVIEW_TYPES.has(contentType)
  }

  /** 文件所有者本人或具备文件管理权限的用户可访问 */
  #assertCanAccess(record: SysStorageFile) {
    const currentUser = this.deps.requestContext.requireCurrentUser()
    const canManage = currentUser.permissions?.includes(PermissionEnum.SYSTEM_STORAGE_FIND_PAGE)

    if (record.ownerId !== currentUser.id && !canManage) {
      throw new HTTPError({
        status: 403,
        message: ErrorEnum.label(ErrorEnum.FORBIDDEN_ERROR),
      })
    }
  }

  /** 批量删除前的归属校验：无文件管理权限时不允许删除他人文件 */
  #assertCanManageAll(records: { ownerId: string }[]) {
    const currentUser = this.deps.requestContext.requireCurrentUser()

    if (currentUser.permissions?.includes(PermissionEnum.SYSTEM_STORAGE_FIND_PAGE)) {
      return
    }

    if (records.some(record => record.ownerId !== currentUser.id)) {
      throw new HTTPError({
        status: 403,
        message: ErrorEnum.label(ErrorEnum.FORBIDDEN_ERROR),
      })
    }
  }
}
