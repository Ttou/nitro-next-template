import { Migration } from '@mikro-orm/migrations';

/** 转交按钮菜单：挂在「待我审批」页面下，与 seeder 的按钮序号一致 */
const MENU_ID = 'b7f3c0a2-1c5e-7a44-9f13-2d6e8b1a4c77';
const MENU_KEY = 'sys.menu.approval.task.transfer';
const PARENT_KEY = 'sys.menu.approval.todo';

/**
 * 审批转交权限（数据迁移）：已有环境按 menu_key 判重插入，全新环境由 seeder 初始化。
 *
 * 转交是 P1 新增的审批动作，管理员与普通用户都授予——待办处理属于发起与审批环节的默认能力。
 */
export class Migration20261211170000 extends Migration {

  override name = 'Migration20261211170000';

  override up(): void | Promise<void> {
    this.addSql(
      `insert into \`sys_menu\` (\`id\`, \`created_at\`, \`updated_at\`, \`menu_name\`, \`menu_key\`, \`menu_type\`, \`order_num\`, \`parent_id\`, \`is_available\`, \`is_delete\`)`
      + ` select '${MENU_ID}', now(), now(), '审批转交', '${MENU_KEY}', 'F', 4, p.\`id\`, '1', '0'`
      + ` from \`sys_menu\` p where p.\`menu_key\` = '${PARENT_KEY}'`
      + ` and not exists (select 1 from \`sys_menu\` where \`menu_key\` = '${MENU_KEY}');`,
    );

    this.addSql(
      `insert ignore into \`rel_role_menu\` (\`role_id\`, \`menu_id\`)`
      + ` select r.\`id\`, m.\`id\` from \`sys_role\` r join \`sys_menu\` m on m.\`menu_key\` = '${MENU_KEY}'`
      + ` where r.\`role_key\` in ('sys.role.admin', 'sys.role.user');`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`delete rm from \`rel_role_menu\` rm join \`sys_menu\` m on m.\`id\` = rm.\`menu_id\` where m.\`menu_key\` = '${MENU_KEY}';`);
    this.addSql(`delete from \`sys_menu\` where \`menu_key\` = '${MENU_KEY}';`);
  }

}
