import type { Dictionary, EntityManager } from '@mikro-orm/core'
import { Seeder } from '@mikro-orm/seeder'
import { YesOrNoEnum } from '../../shared/enums/index.ts'
import { SysDeptEntity } from '../entities/index.ts'

/**
 * 部门种子数据：按「集团 → 分公司 → 部门」三级创建。
 *
 * 层级拆分是为了让子级 Seeder 能通过 context 拿到父级实体 ID。
 */
class FirstLevelSeeder extends Seeder {
  run(em: EntityManager, context: Dictionary) {
    context.ryDept = em.create(SysDeptEntity, { deptKey: 'ry', deptName: '若依科技', isAvailable: YesOrNoEnum.YES })
  }
}

/** 二级部门：挂在集团下的分公司 */
class SecondLevelSeeder extends Seeder {
  run(em: EntityManager, context: Dictionary) {
    const { ryDept } = context
    context.rySzDept = em.create(SysDeptEntity, {
      deptKey: 'ry.sz',
      deptName: '深圳分公司',
      parentId: ryDept.id,
      isAvailable: YesOrNoEnum.YES,
    })
  }
}

/** 三级部门：分公司下属的职能与业务部门 */
class ThirdLevelSeeder extends Seeder {
  run(em: EntityManager, context: Dictionary) {
    const { rySzDept } = context
    em.create(SysDeptEntity, {
      deptKey: 'ry.sz.develop',
      deptName: '研发部门',
      parentId: rySzDept.id,
      isAvailable: YesOrNoEnum.YES,
    })
    em.create(SysDeptEntity, {
      deptKey: 'ry.sz.market',
      deptName: '市场部门',
      parentId: rySzDept.id,
      isAvailable: YesOrNoEnum.YES,
    })
    em.create(SysDeptEntity, {
      deptKey: 'ry.sz.test',
      deptName: '测试部门',
      parentId: rySzDept.id,
      isAvailable: YesOrNoEnum.YES,
    })
    em.create(SysDeptEntity, {
      deptKey: 'ry.sz.finance',
      deptName: '财务部门',
      parentId: rySzDept.id,
      isAvailable: YesOrNoEnum.YES,
    })
    em.create(SysDeptEntity, {
      deptKey: 'ry.sz.operation',
      deptName: '运维部门',
      parentId: rySzDept.id,
      isAvailable: YesOrNoEnum.YES,
    })
  }
}

/** 部门种子入口：汇总三级 Seeder，共享同一个 context */
export class SysDeptSeeder extends Seeder {
  async run(em: EntityManager, context: Dictionary) {
    await this.call(em, [FirstLevelSeeder, SecondLevelSeeder, ThirdLevelSeeder], context)
  }
}
