import type { Dictionary, EntityManager } from '@mikro-orm/core'
import { Seeder } from '@mikro-orm/seeder'
import { YesOrNoEnum } from '../../shared/enums/index.ts'
import { SysDictTypeEntity } from '../entities/index.ts'

/**
 * 字典类型种子：初始化性别与审批模板分类字典，并把类型实体写入 context 供字典数据 Seeder 引用。
 */
export class SysDictTypeSeeder extends Seeder {
  run(em: EntityManager, context: Dictionary) {
    context.sexDictType = em.create(SysDictTypeEntity, {
      dictName: '性别',
      dictType: 'sys.user.sex',
      isAvailable: YesOrNoEnum.YES,
    })
    context.approvalCategoryDictType = em.create(SysDictTypeEntity, {
      dictName: '审批模板分类',
      dictType: 'approval_category',
      isAvailable: YesOrNoEnum.YES,
    })
  }
}
