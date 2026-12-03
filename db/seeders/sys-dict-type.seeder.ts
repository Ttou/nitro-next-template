import type { Database } from '../database.ts'
import { YesOrNoEnum } from '../../shared/enums/index.ts'
import { sysDictType } from '../schema/index.ts'

/**
 * 字典类型种子：初始化性别字典，并把字典类型返回给字典数据 Seeder 引用。
 */
export async function seedSysDictType(db: Database) {
  const sexDictType = {
    dictName: '性别',
    dictType: 'sys.user.sex',
    isAvailable: YesOrNoEnum.YES,
  }

  await db.insert(sysDictType).values(sexDictType)

  return { sexDictType }
}
