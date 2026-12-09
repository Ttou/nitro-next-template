import type { CreateMonitorJobReqDto, FindMonitorJobPageReqDto, RemoveReqDto, RunMonitorJobReqDto, UpdateMonitorJobAvailableReqDto, UpdateMonitorJobReqDto } from '~shared/dtos'
import { EntityManager } from '@mikro-orm/mysql'
import { BadRequestException, Injectable } from '@nestjs/common'
import { SysJobEntity } from '~db/entities'
import { ErrorEnum } from '~server/constants'
import { ContextService } from '~server/modules/context'
import { assertValidCron, JobSchedulerService, JobTaskService, nextRunAt } from '~server/modules/queues'
import { YesOrNoEnum } from '~shared/enums'

/**
 * 定时任务服务：维护任务定义，并在增删改、启停、手动执行时同步 BullMQ 调度器。
 *
 * 数据库是调度真相来源，Redis 中的排期可通过重启对齐恢复。
 */
@Injectable()
export class MonitorJobService {
  constructor(
    private em: EntityManager,
    private jobSchedulerService: JobSchedulerService,
    private jobTaskService: JobTaskService,
    private contextService: ContextService,
  ) {}

  /** 分页查询定时任务，并为启用的任务计算下次执行时间 */
  async findPage(dto: FindMonitorJobPageReqDto) {
    const { page, pageSize, ...rest } = dto

    const [data, total] = await this.em.findAndCount(SysJobEntity, {
      $and: [
        {
          isDelete: { $eq: YesOrNoEnum.NO },
        },
        {
          jobName: rest.jobName
            ? { $like: `%${rest.jobName}%` }
            : {},
          jobKey: rest.jobKey
            ? { $like: `%${rest.jobKey}%` }
            : {},
          isAvailable: rest.isAvailable
            ? { $eq: rest.isAvailable }
            : {},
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

    return {
      page,
      pageSize,
      data: data.map(item => ({
        ...item,
        nextRunAt: item.isAvailable === YesOrNoEnum.YES
          ? nextRunAt(item.cronExpression) ?? null
          : null,
      })),
      total,
    }
  }

  /** 可调度的内置任务处理器选项 */
  async findTaskOptions() {
    return this.jobTaskService.list()
  }

  /** 新建定时任务；任务处理器必须已注册，同一处理器可配置多条调度 */
  async create(dto: CreateMonitorJobReqDto) {
    if (!this.jobTaskService.has(dto.jobKey)) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.JOB_TASK_NOT_FOUND_ERROR))
    }

    assertValidCron(dto.cronExpression)

    const entity = this.em.create(SysJobEntity, {
      jobName: dto.jobName,
      jobKey: dto.jobKey,
      cronExpression: dto.cronExpression,
      isAvailable: dto.isAvailable ?? YesOrNoEnum.YES,
      remark: dto.remark ?? null,
    })

    this.contextService.bindCurrentUserToEntity(entity, 'create')
    await this.em.persist(entity).flush()

    if (entity.isAvailable === YesOrNoEnum.YES) {
      await this.jobSchedulerService.schedule(entity)
    }
  }

  /**
   * 更新定时任务：jobKey 创建后不可修改，按 id + jobKey 定位；
   * 启用状态或 Cron 变化后重建调度器，停用时移除排期。
   */
  async update(dto: UpdateMonitorJobReqDto) {
    const record = await this.em.findOne(SysJobEntity, {
      id: dto.id,
      jobKey: dto.jobKey,
      isDelete: YesOrNoEnum.NO,
    })

    if (!record) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.JOB_NOT_FOUND_ERROR))
    }

    assertValidCron(dto.cronExpression)

    const isAvailable = dto.isAvailable ?? record.isAvailable

    if (isAvailable === YesOrNoEnum.YES && !this.jobTaskService.has(dto.jobKey)) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.JOB_TASK_NOT_FOUND_ERROR))
    }

    record.jobName = dto.jobName
    record.cronExpression = dto.cronExpression
    record.isAvailable = isAvailable
    record.remark = dto.remark ?? null
    this.contextService.bindCurrentUserToEntity(record, 'update')
    await this.em.flush()

    if (isAvailable === YesOrNoEnum.YES) {
      await this.jobSchedulerService.schedule(record)
    }
    else {
      await this.jobSchedulerService.unschedule(record.id)
    }
  }

  /** 启用/停用定时任务：启用时校验处理器与 Cron 后注册排期，停用即移除 */
  async toggleAvailable(dto: UpdateMonitorJobAvailableReqDto) {
    const record = await this.em.findOne(SysJobEntity, {
      id: dto.id,
      isDelete: YesOrNoEnum.NO,
    })

    if (!record) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.JOB_NOT_FOUND_ERROR))
    }

    if (dto.isAvailable === YesOrNoEnum.YES) {
      if (!this.jobTaskService.has(record.jobKey)) {
        throw new BadRequestException(ErrorEnum.label(ErrorEnum.JOB_TASK_NOT_FOUND_ERROR))
      }

      assertValidCron(record.cronExpression)
    }

    record.isAvailable = dto.isAvailable
    this.contextService.bindCurrentUserToEntity(record, 'update')
    await this.em.flush()

    if (dto.isAvailable === YesOrNoEnum.YES) {
      await this.jobSchedulerService.schedule(record)
    }
    else {
      await this.jobSchedulerService.unschedule(record.id)
    }
  }

  /** 手动触发一次任务，立即入队；执行结果稍后可在调度日志中查看 */
  async run(dto: RunMonitorJobReqDto) {
    const record = await this.em.findOne(SysJobEntity, {
      id: dto.id,
      isDelete: YesOrNoEnum.NO,
    })

    if (!record) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.JOB_NOT_FOUND_ERROR))
    }

    if (!this.jobTaskService.has(record.jobKey)) {
      throw new BadRequestException(ErrorEnum.label(ErrorEnum.JOB_TASK_NOT_FOUND_ERROR))
    }

    await this.jobSchedulerService.runNow(record, this.contextService.getCurrentUser().userName)
  }

  /** 按 ID 批量软删除任务，并移除对应调度器 */
  async remove(dto: RemoveReqDto) {
    await this.em.nativeUpdate(SysJobEntity, {
      id: { $in: dto.ids },
      isDelete: YesOrNoEnum.NO,
    }, {
      isDelete: YesOrNoEnum.YES,
      updateBy: this.contextService.getCurrentUser().userName,
    })

    await Promise.all(dto.ids.map(id => this.jobSchedulerService.unschedule(id)))
  }
}
