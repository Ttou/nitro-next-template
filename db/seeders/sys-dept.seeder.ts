import type { Database } from '../database.ts'
import { YesOrNoEnum } from '../../shared/enums/index.ts'
import { generateId } from '../../shared/utils/index.ts'
import { sysDept } from '../schema/index.ts'

/**
 * 部门种子数据：按「集团 → 分公司 → 部门」三级创建。
 */
export async function seedSysDept(db: Database) {
  const ryDept = {
    id: generateId(),
    deptKey: 'ry',
    deptName: '若依科技',
    isAvailable: YesOrNoEnum.YES,
  }
  const rySzDept = {
    id: generateId(),
    deptKey: 'ry.sz',
    deptName: '深圳分公司',
    parentId: ryDept.id,
    isAvailable: YesOrNoEnum.YES,
  }

  await db.insert(sysDept).values([
    ryDept,
    rySzDept,
    {
      deptKey: 'ry.sz.develop',
      deptName: '研发部门',
      parentId: rySzDept.id,
      isAvailable: YesOrNoEnum.YES,
    },
    {
      deptKey: 'ry.sz.market',
      deptName: '市场部门',
      parentId: rySzDept.id,
      isAvailable: YesOrNoEnum.YES,
    },
    {
      deptKey: 'ry.sz.test',
      deptName: '测试部门',
      parentId: rySzDept.id,
      isAvailable: YesOrNoEnum.YES,
    },
    {
      deptKey: 'ry.sz.finance',
      deptName: '财务部门',
      parentId: rySzDept.id,
      isAvailable: YesOrNoEnum.YES,
    },
    {
      deptKey: 'ry.sz.operation',
      deptName: '运维部门',
      parentId: rySzDept.id,
      isAvailable: YesOrNoEnum.YES,
    },
  ])
}
