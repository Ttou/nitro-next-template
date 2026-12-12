import { Migration } from '@mikro-orm/migrations';

/** 审批改派按钮菜单：挂在「待我审批」页面下，仅授予管理员 */
const MENU_ID = 'c4e8b2a1-6f3d-7b52-8a90-3d1f5e7c9b44';
const MENU_KEY = 'sys.menu.approval.task.reassign';
const PARENT_KEY = 'sys.menu.approval.todo';

/**
 * 审批改派权限（数据迁移）：管理员可查看全部待办并改派，用于审批人停用 / 离职后解卡。
 *
 * 已有环境按 menu_key 判重插入，全新环境由 seeder 初始化。
 */
export class Migration20261212053130 extends Migration {

  override name = 'Migration20261212053130';

  override up(): void | Promise<void> {
    this.addSql(
      `insert into \`sys_menu\` (\`id\`, \`created_at\`, \`updated_at\`, \`menu_name\`, \`menu_key\`, \`menu_type\`, \`order_num\`, \`parent_id\`, \`is_available\`, \`is_delete\`)`
      + ` select '${MENU_ID}', now(), now(), '审批改派', '${MENU_KEY}', 'F', 6, p.\`id\`, '1', '0'`
      + ` from \`sys_menu\` p where p.\`menu_key\` = '${PARENT_KEY}'`
      + ` and not exists (select 1 from \`sys_menu\` where \`menu_key\` = '${MENU_KEY}');`,
    );

    this.addSql(
      `insert ignore into \`rel_role_menu\` (\`role_id\`, \`menu_id\`)`
      + ` select r.\`id\`, m.\`id\` from \`sys_role\` r join \`sys_menu\` m on m.\`menu_key\` = '${MENU_KEY}'`
      + ` where r.\`role_key\` = 'sys.role.admin';`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`delete rm from \`rel_role_menu\` rm join \`sys_menu\` m on m.\`id\` = rm.\`menu_id\` where m.\`menu_key\` = '${MENU_KEY}';`);
    this.addSql(`delete from \`sys_menu\` where \`menu_key\` = '${MENU_KEY}';`);
  }

}
