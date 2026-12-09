import type { Dictionary, EntityManager } from '@mikro-orm/core'
import { Seeder } from '@mikro-orm/seeder'
import { YesOrNoEnum } from '../../shared/enums/index.ts'
import { SysJobEntity } from '../entities/index.ts'

/**
 * 定时任务种子数据：内置任务默认停用，由管理员在「系统监控 / 定时任务」中按需启用。
 */
export class SysJobSeeder extends Seeder {
  async run(em: EntityManager, _context: Dictionary) {
    em.create(SysJobEntity, {
      jobName: '孤儿文件清理',
      jobKey: 'storage-orphan-sweep',
      cronExpression: '0 0 3 * * *',
      isAvailable: YesOrNoEnum.NO,
      remark: '每天凌晨 3 点清理孤儿对象与悬挂记录，仅处理超过保留期的数据',
    })
  }
}
