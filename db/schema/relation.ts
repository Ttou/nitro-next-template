import { foreignKey, index, mysqlTable, primaryKey, varchar } from 'drizzle-orm/mysql-core'
import { sysDept } from './dept.ts'
import { sysMenu } from './menu.ts'
import { sysPost } from './post.ts'
import { sysRole } from './role.ts'
import { sysUser } from './user.ts'

/** 用户-部门 */
export const relUserDept = mysqlTable('rel_user_dept', {
  userId: varchar('user_id', { length: 36 }).notNull(),
  deptId: varchar('dept_id', { length: 36 }).notNull(),
}, t => [
  primaryKey({
    columns: [t.userId, t.deptId],
  }),
  index('rel_user_dept_user_id_index').on(t.userId),
  index('rel_user_dept_dept_id_index').on(t.deptId),
  foreignKey({
    name: 'rel_user_dept_user_id_foreign',
    columns: [t.userId],
    foreignColumns: [sysUser.id],
  }).onUpdate('cascade').onDelete('cascade'),
  foreignKey({
    name: 'rel_user_dept_dept_id_foreign',
    columns: [t.deptId],
    foreignColumns: [sysDept.id],
  }).onUpdate('cascade').onDelete('cascade'),
])

/** 用户-岗位 */
export const relUserPost = mysqlTable('rel_user_post', {
  userId: varchar('user_id', { length: 36 }).notNull(),
  postId: varchar('post_id', { length: 36 }).notNull(),
}, t => [
  primaryKey({
    columns: [t.userId, t.postId],
  }),
  index('rel_user_post_user_id_index').on(t.userId),
  index('rel_user_post_post_id_index').on(t.postId),
  foreignKey({
    name: 'rel_user_post_user_id_foreign',
    columns: [t.userId],
    foreignColumns: [sysUser.id],
  }).onUpdate('cascade').onDelete('cascade'),
  foreignKey({
    name: 'rel_user_post_post_id_foreign',
    columns: [t.postId],
    foreignColumns: [sysPost.id],
  }).onUpdate('cascade').onDelete('cascade'),
])

/** 用户-角色 */
export const relUserRole = mysqlTable('rel_user_role', {
  userId: varchar('user_id', { length: 36 }).notNull(),
  roleId: varchar('role_id', { length: 36 }).notNull(),
}, t => [
  primaryKey({
    columns: [t.userId, t.roleId],
  }),
  index('rel_user_role_user_id_index').on(t.userId),
  index('rel_user_role_role_id_index').on(t.roleId),
  foreignKey({
    name: 'rel_user_role_user_id_foreign',
    columns: [t.userId],
    foreignColumns: [sysUser.id],
  }).onUpdate('cascade').onDelete('cascade'),
  foreignKey({
    name: 'rel_user_role_role_id_foreign',
    columns: [t.roleId],
    foreignColumns: [sysRole.id],
  }).onUpdate('cascade').onDelete('cascade'),
])

/** 角色-部门（数据权限自定义范围） */
export const relRoleDept = mysqlTable('rel_role_dept', {
  roleId: varchar('role_id', { length: 36 }).notNull(),
  deptId: varchar('dept_id', { length: 36 }).notNull(),
}, t => [
  primaryKey({
    columns: [t.roleId, t.deptId],
  }),
  index('rel_role_dept_role_id_index').on(t.roleId),
  index('rel_role_dept_dept_id_index').on(t.deptId),
  foreignKey({
    name: 'rel_role_dept_role_id_foreign',
    columns: [t.roleId],
    foreignColumns: [sysRole.id],
  }).onUpdate('cascade').onDelete('cascade'),
  foreignKey({
    name: 'rel_role_dept_dept_id_foreign',
    columns: [t.deptId],
    foreignColumns: [sysDept.id],
  }).onUpdate('cascade').onDelete('cascade'),
])

/** 角色-菜单 */
export const relRoleMenu = mysqlTable('rel_role_menu', {
  roleId: varchar('role_id', { length: 36 }).notNull(),
  menuId: varchar('menu_id', { length: 36 }).notNull(),
}, t => [
  primaryKey({
    columns: [t.roleId, t.menuId],
  }),
  index('rel_role_menu_role_id_index').on(t.roleId),
  index('rel_role_menu_menu_id_index').on(t.menuId),
  foreignKey({
    name: 'rel_role_menu_role_id_foreign',
    columns: [t.roleId],
    foreignColumns: [sysRole.id],
  }).onUpdate('cascade').onDelete('cascade'),
  foreignKey({
    name: 'rel_role_menu_menu_id_foreign',
    columns: [t.menuId],
    foreignColumns: [sysMenu.id],
  }).onUpdate('cascade').onDelete('cascade'),
])

export type RelUserDept = typeof relUserDept.$inferSelect
export type RelUserPost = typeof relUserPost.$inferSelect
export type RelUserRole = typeof relUserRole.$inferSelect
export type RelRoleDept = typeof relRoleDept.$inferSelect
export type RelRoleMenu = typeof relRoleMenu.$inferSelect
