import type { StoredUpload } from '@nestjs/storage'
import type { CreateSystemPostReqDto, FindSystemPostPageReqDto, RemoveReqDto, UpdateSystemPostReqDto } from '~shared/dtos'
import { extname } from 'node:path'
import { Body, Controller, Delete, Post, UploadedFile, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-node'
import { StorageDisk, uploadToDisk } from '@nestjs/storage'
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { XltCheckPermission } from '@xlt-token/nestjs'
import { ExcelService } from '~nestjs-modules/excel'
import { s3Disk } from '~server/configs'
import { OperLog } from '~server/interceptors'
import { ImportTaskStoreService } from '~server/modules/import-task'
import { composeContentTypeDetectors, detectXlsxContentType, XLSX_CONTENT_TYPE } from '~server/validators'
import { createSystemPostReqSchema, findSystemPostPageReqSchema, findSystemPostPageResSchema, importTaskStartResSchema, removeReqSchema, updateSystemPostReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { generateId } from '~shared/utils'
import { exportSystemPostExcel, importSystemPostExcel } from './post.excel'
import { SystemPostService } from './post.service'

/**
 * 系统岗位接口：岗位的增删改查、Excel 导入导出，
 * 导入先解析为任务，再经 SSE 接口分批落库
 */
@ApiTags('系统岗位接口')
@ApiBearerAuth()
@Controller()
export class SystemPostController {
  constructor(
    private systemPostService: SystemPostService,
    private excelService: ExcelService,
    private disk: StorageDisk,
    private importTaskStoreService: ImportTaskStoreService,
  ) {}

  @ApiOperation({ summary: '创建岗位' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '岗位管理', businessType: OperLogBusinessTypeEnum.INSERT })
  @XltCheckPermission(PermissionEnum.SYSTEM_POST_CREATE)
  @Post('create')
  async create(@Body({
    schema: createSystemPostReqSchema(),
  }) dto: CreateSystemPostReqDto,
  ) {
    return await this.systemPostService.create(dto)
  }

  @ApiOperation({ summary: '查询岗位分页列表' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: findSystemPostPageResSchema(),
  })
  @XltCheckPermission(PermissionEnum.SYSTEM_POST_FIND_PAGE)
  @Post('findPage')
  async findPage(@Body({
    schema: findSystemPostPageReqSchema(),
  }) dto: FindSystemPostPageReqDto,
  ) {
    return await this.systemPostService.findPage(dto)
  }

  @ApiOperation({ summary: '删除岗位' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '岗位管理', businessType: OperLogBusinessTypeEnum.DELETE })
  @XltCheckPermission(PermissionEnum.SYSTEM_POST_REMOVE)
  @Delete('remove')
  async remove(@Body({
    schema: removeReqSchema(),
  }) dto: RemoveReqDto,
  ) {
    return await this.systemPostService.remove(dto)
  }

  @ApiOperation({ summary: '更新岗位' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '岗位管理', businessType: OperLogBusinessTypeEnum.UPDATE })
  @XltCheckPermission(PermissionEnum.SYSTEM_POST_UPDATE)
  @Post('update')
  async update(@Body({
    schema: updateSystemPostReqSchema(),
  }) dto: UpdateSystemPostReqDto,
  ) {
    return await this.systemPostService.update(dto)
  }

  @ApiOperation({ summary: '导出岗位' })
  @ApiOkResponse({
    description: '请求成功',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @OperLog({ title: '岗位管理', businessType: OperLogBusinessTypeEnum.EXPORT })
  @XltCheckPermission(PermissionEnum.SYSTEM_POST_EXPORT)
  @Post('export')
  async export(@Body({
    schema: findSystemPostPageReqSchema(),
  }) dto: FindSystemPostPageReqDto,
  ) {
    const { data } = await this.systemPostService.findPage(dto)
    return this.excelService.exportFile(exportSystemPostExcel(), data)
  }

  @ApiOperation({ summary: '导出系统岗位导入模板' })
  @ApiOkResponse({
    description: '请求成功',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @XltCheckPermission(PermissionEnum.SYSTEM_POST_IMPORT)
  @Post('exportTemplate')
  async exportTemplate() {
    return this.excelService.exportFile(importSystemPostExcel(), [])
  }

  @ApiOperation({ summary: '导入系统岗位' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: importTaskStartResSchema(),
  })
  @UseInterceptors(FileInterceptor('file', {
    defParamCharset: 'utf8',
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
    storage: uploadToDisk({
      disk: s3Disk,
      contentTypes: [XLSX_CONTENT_TYPE],
      contentTypeSampleBytes: 64 * 1024,
      detectContentType: composeContentTypeDetectors(detectXlsxContentType),
      key: file => `${generateId()}${extname(file.originalname)}`,
    }),
  }))
  @OperLog({ title: '岗位管理', businessType: OperLogBusinessTypeEnum.IMPORT })
  @XltCheckPermission(PermissionEnum.SYSTEM_POST_IMPORT)
  @Post('importTemplate')
  async importTemplate(@UploadedFile() file: StoredUpload) {
    // 文件仅暂存到 S3 用于解析，finally 中销毁流并删除临时文件
    const { body } = await this.disk.get(file.key)

    try {
      const excel = importSystemPostExcel()
      const data = await this.excelService.importFile(excel, body)
      const taskId = await this.importTaskStoreService.create('post', data, this.excelService.getHeaders(excel))

      return { taskId }
    }
    finally {
      body.destroy()
      await this.disk.delete(file.key)
    }
  }
}
