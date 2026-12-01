/**
 * 缓存监控接口：浏览缓存键、查看键值并删除或清空缓存。
 */
import type { FindMonitorCacheByKeyReqDto, FindMonitorCachePageReqDto, RemoveMonitorCacheReqDto } from '~shared/dtos'
import { Body, Controller, Delete, Get, Post, Query } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { XltCheckPermission } from '@xlt-token/nestjs'
import { OperLog } from '~server/interceptors'
import { findMonitorCacheByKeyReqSchema, findMonitorCachePageReqSchema, findMonitorCachePageResSchema, removeMonitorCacheReqSchema } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { MonitorCacheService } from './cache.service'

@ApiTags('缓存监控接口')
@ApiBearerAuth()
@Controller()
/** 缓存监控接口 */
export class MonitorCacheController {
  constructor(
    private monitorCacheService: MonitorCacheService,
  ) {}

  @ApiOperation({ summary: '查询缓存列表' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: findMonitorCachePageResSchema(),
  })
  @XltCheckPermission(PermissionEnum.MONITOR_CACHE_FIND_PAGE)
  @Post('findPage')
  async findPage(@Body({
    schema: findMonitorCachePageReqSchema(),
  }) dto: FindMonitorCachePageReqDto,
  ) {
    return await this.monitorCacheService.findPage(dto)
  }

  @ApiOperation({ summary: '根据键名查询缓存详情' })
  @ApiOkResponse({ description: '请求成功', type: Object })
  @XltCheckPermission(PermissionEnum.MONITOR_CACHE_FIND_BY_KEY)
  @Get('findByKey')
  async findByKey(@Query({
    schema: findMonitorCacheByKeyReqSchema(),
  }) dto: FindMonitorCacheByKeyReqDto,
  ) {
    return await this.monitorCacheService.findByKey(dto)
  }

  @ApiOperation({ summary: '删除缓存' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '缓存监控', businessType: OperLogBusinessTypeEnum.DELETE })
  @XltCheckPermission(PermissionEnum.MONITOR_CACHE_REMOVE)
  @Delete('remove')
  async remove(@Body({
    schema: removeMonitorCacheReqSchema(),
  }) dto: RemoveMonitorCacheReqDto,
  ) {
    return await this.monitorCacheService.remove(dto)
  }

  @ApiOperation({ summary: '清空缓存' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '缓存监控', businessType: OperLogBusinessTypeEnum.CLEAN })
  @XltCheckPermission(PermissionEnum.MONITOR_CACHE_CLEAR)
  @Delete('clear')
  async clear() {
    return await this.monitorCacheService.clear()
  }
}
