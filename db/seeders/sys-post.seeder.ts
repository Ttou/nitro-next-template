import type { Database } from '../database.ts'
import { YesOrNoEnum } from '../../shared/enums/index.ts'
import { sysPost } from '../schema/index.ts'

/**
 * 岗位种子数据：初始化董事长、项目经理、人力资源、普通员工四个内置岗位。
 */
export async function seedSysPost(db: Database) {
  await db.insert(sysPost).values([
    { postKey: 'ceo', postName: '董事长', isAvailable: YesOrNoEnum.YES },
    { postKey: 'se', postName: '项目经理', isAvailable: YesOrNoEnum.YES },
    { postKey: 'hr', postName: '人力资源', isAvailable: YesOrNoEnum.YES },
    { postKey: 'user', postName: '普通员工', isAvailable: YesOrNoEnum.YES },
  ])
}
