import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { XltCheckPermission } from '@xlt-token/nestjs'
import { OperLog } from '~server/interceptors'
import { ApprovalIdParamDto, ApprovalTemplateDetailResDto, CreateApprovalTemplateReqDto, FindApprovalTemplatePageReqDto, FindApprovalTemplatePageResDto, RemoveReqDto, SysApprovalTemplateEntityDto, UpdateApprovalTemplateReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { ApprovalTemplateService } from './template.service'

/**
 * 审批模板接口：模板与节点一起维护，修改后 version + 1
 */
@ApiTags('审批模板接口')
@ApiBearerAuth()
@Controller('template')
export class ApprovalTemplateController {
  constructor(
    private readonly templateService: ApprovalTemplateService,
  ) {}

  @ApiOperation({ summary: '新建审批模板' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '审批模板', businessType: OperLogBusinessTypeEnum.INSERT })
  @XltCheckPermission(PermissionEnum.APPROVAL_TEMPLATE_CREATE)
  @Post('create')
  async create(@Body() dto: CreateApprovalTemplateReqDto) {
    return await this.templateService.create(dto)
  }

  @ApiOperation({ summary: '查询审批模板分页列表' })
  @ApiOkResponse({ description: '请求成功', type: FindApprovalTemplatePageResDto })
  @XltCheckPermission(PermissionEnum.APPROVAL_TEMPLATE_FIND_PAGE)
  @Post('findPage')
  async findPage(@Body() dto: FindApprovalTemplatePageReqDto) {
    return await this.templateService.findPage(dto)
  }

  @ApiOperation({ summary: '查询启用中的模板列表' })
  @ApiOkResponse({
    description: '请求成功',
    type: [SysApprovalTemplateEntityDto],
  })
  @XltCheckPermission(PermissionEnum.APPROVAL_TEMPLATE_FIND_PAGE)
  @Get('findList')
  async findList() {
    return await this.templateService.findAvailableList()
  }

  @ApiOperation({ summary: '查询模板详情（含节点）' })
  @ApiOkResponse({
    description: '请求成功',
    type: ApprovalTemplateDetailResDto,
  })
  @XltCheckPermission(PermissionEnum.APPROVAL_TEMPLATE_FIND_PAGE)
  @Get(':id')
  async findDetail(@Param() param: ApprovalIdParamDto) {
    return await this.templateService.findDetail(param.id)
  }

  @ApiOperation({ summary: '删除审批模板' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '审批模板', businessType: OperLogBusinessTypeEnum.DELETE })
  @XltCheckPermission(PermissionEnum.APPROVAL_TEMPLATE_REMOVE)
  @Delete('remove')
  async remove(@Body() dto: RemoveReqDto) {
    return await this.templateService.remove(dto)
  }

  @ApiOperation({ summary: '更新审批模板' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '审批模板', businessType: OperLogBusinessTypeEnum.UPDATE })
  @XltCheckPermission(PermissionEnum.APPROVAL_TEMPLATE_UPDATE)
  @Post('update')
  async update(@Body() dto: UpdateApprovalTemplateReqDto) {
    return await this.templateService.update(dto)
  }

  @ApiOperation({ summary: '启用 / 停用审批模板' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '审批模板', businessType: OperLogBusinessTypeEnum.UPDATE })
  @XltCheckPermission(PermissionEnum.APPROVAL_TEMPLATE_UPDATE)
  @Patch(':id/toggleAvailable')
  async toggleAvailable(@Param() param: ApprovalIdParamDto) {
    return await this.templateService.toggleAvailable(param.id)
  }
}
