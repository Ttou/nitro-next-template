import type { Dictionary, EntityManager } from '@mikro-orm/core'
import { Seeder } from '@mikro-orm/seeder'
import { YesOrNoEnum } from '../../shared/enums/index.ts'
import { SysDictDataEntity } from '../entities/index.ts'

/**
 * 字典数据种子：初始化性别字典项。
 *
 * dictType 取自 context.sexDictType，需保证字典类型 Seeder 先执行。
 */
export class SysDictDataSeeder extends Seeder {
  run(em: EntityManager, context: Dictionary) {
    context.sexMaleDictData = em.create(SysDictDataEntity, {
      dictLabel: '男',
      dictValue: '1',
      dictType: context.sexDictType.dictType,
      isAvailable: YesOrNoEnum.YES,
    })
    em.create(SysDictDataEntity, {
      dictLabel: '女',
      dictValue: '2',
      dictType: context.sexDictType.dictType,
      isAvailable: YesOrNoEnum.YES,
    })
    em.create(SysDictDataEntity, {
      dictLabel: '未知',
      dictValue: '3',
      dictType: context.sexDictType.dictType,
      isAvailable: YesOrNoEnum.YES,
    })

    for (const item of [
      { dictLabel: '人事', dictValue: 'hr' },
      { dictLabel: '财务', dictValue: 'finance' },
      { dictLabel: 'IT', dictValue: 'it' },
      { dictLabel: '行政', dictValue: 'admin' },
      { dictLabel: '其他', dictValue: 'other' },
    ]) {
      em.create(SysDictDataEntity, {
        ...item,
        dictType: context.approvalCategoryDictType.dictType,
        isAvailable: YesOrNoEnum.YES,
      })
    }
  }
}
