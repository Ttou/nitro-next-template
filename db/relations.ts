import { defineRelations } from 'drizzle-orm'
import * as schema from './schema/index.ts'

export const relations = defineRelations(schema, r => ({
  sysUser: {
    depts: r.many.sysDept({
      from: r.sysUser.id.through(r.relUserDept.userId),
      to: r.sysDept.id.through(r.relUserDept.deptId),
    }),
    posts: r.many.sysPost({
      from: r.sysUser.id.through(r.relUserPost.userId),
      to: r.sysPost.id.through(r.relUserPost.postId),
    }),
    roles: r.many.sysRole({
      from: r.sysUser.id.through(r.relUserRole.userId),
      to: r.sysRole.id.through(r.relUserRole.roleId),
    }),
  },
  sysDept: {
    users: r.many.sysUser({
      from: r.sysDept.id.through(r.relUserDept.deptId),
      to: r.sysUser.id.through(r.relUserDept.userId),
    }),
    roles: r.many.sysRole({
      from: r.sysDept.id.through(r.relRoleDept.deptId),
      to: r.sysRole.id.through(r.relRoleDept.roleId),
    }),
  },
  sysPost: {
    users: r.many.sysUser({
      from: r.sysPost.id.through(r.relUserPost.postId),
      to: r.sysUser.id.through(r.relUserPost.userId),
    }),
  },
  sysRole: {
    users: r.many.sysUser({
      from: r.sysRole.id.through(r.relUserRole.roleId),
      to: r.sysUser.id.through(r.relUserRole.userId),
    }),
    depts: r.many.sysDept({
      from: r.sysRole.id.through(r.relRoleDept.roleId),
      to: r.sysDept.id.through(r.relRoleDept.deptId),
    }),
    menus: r.many.sysMenu({
      from: r.sysRole.id.through(r.relRoleMenu.roleId),
      to: r.sysMenu.id.through(r.relRoleMenu.menuId),
    }),
  },
  sysMenu: {
    roles: r.many.sysRole({
      from: r.sysMenu.id.through(r.relRoleMenu.menuId),
      to: r.sysRole.id.through(r.relRoleMenu.roleId),
    }),
  },
}))
