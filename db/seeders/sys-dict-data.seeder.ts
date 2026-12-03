import type { Database } from '../database.ts'
import { YesOrNoEnum } from '../../shared/enums/index.ts'
import { sysDictData } from '../schema/index.ts'

/**
 * 字典数据种子：初始化性别字典项，依次为男、女、未知。
 *
 * 返回「男」的字典值，供用户 Seeder 写入性别。
 */
export async function seedSysDictData(db: Database, dictType: string) {
  const sexMaleDictData = {
    dictLabel: '男',
    dictValue: '1',
    dictType,
    isAvailable: YesOrNoEnum.YES,
  }

  await db.insert(sysDictData).values([
    sexMaleDictData,
    {
      dictLabel: '女',
      dictValue: '2',
      dictType,
      isAvailable: YesOrNoEnum.YES,
    },
    {
      dictLabel: '未知',
      dictValue: '3',
      dictType,
      isAvailable: YesOrNoEnum.YES,
    },
  ])

  return { sexMaleDictData }
}
