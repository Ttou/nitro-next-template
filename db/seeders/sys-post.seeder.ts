import type { Dictionary, EntityManager } from '@mikro-orm/core'
import { Seeder } from '@mikro-orm/seeder'
import { YesOrNoEnum } from '../../shared/enums/index.ts'
import { SysPostEntity } from '../entities/index.ts'

/**
 * 岗位种子数据：初始化董事长、项目经理、人力资源、普通员工四个内置岗位。
 */
export class SysPostSeeder extends Seeder {
  run(em: EntityManager, _context: Dictionary) {
    em.create(SysPostEntity, { postKey: 'ceo', postName: '董事长', isAvailable: YesOrNoEnum.YES })
    em.create(SysPostEntity, { postKey: 'se', postName: '项目经理', isAvailable: YesOrNoEnum.YES })
    em.create(SysPostEntity, { postKey: 'hr', postName: '人力资源', isAvailable: YesOrNoEnum.YES })
    em.create(SysPostEntity, { postKey: 'user', postName: '普通员工', isAvailable: YesOrNoEnum.YES })
  }
}
