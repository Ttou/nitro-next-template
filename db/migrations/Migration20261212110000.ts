import { Migration } from '@mikro-orm/migrations';

/** 审批加签按钮：挂在「待我审批」页面下，仅管理员默认可见 */
const MENU_ID = 'b7d3a1f4-5c9e-7b62-8a41-2f6d8e0c3a97';
const MENU_KEY = 'sys.menu.approval.task.addSigner';
const PARENT_KEY = 'sys.menu.approval.todo';

/** 日志动作枚举（加签前） */
const LOG_ACTION_ENUM = `enum('SUBMIT','APPROVE','REJECT','CANCEL','TRANSFER','CC')`;

/**
 * 审批加签：扩展流转日志动作枚举，并补充「审批加签」按钮权限。
 *
 * 已有环境按 menu_key 判重插入，全新环境由 seeder 初始化。
 */
export class Migration20261212110000 extends Migration {

  override name = 'Migration20261212110000';

  override up(): void | Promise<void> {
    this.addSql(
      `alter table \`sys_approval_log\` modify \`action\` enum('SUBMIT','APPROVE','REJECT','CANCEL','TRANSFER','CC','ADD_SIGNER') not null;`,
    );

    this.addSql(
      `insert into \`sys_menu\` (\`id\`, \`created_at\`, \`updated_at\`, \`menu_name\`, \`menu_key\`, \`menu_type\`, \`order_num\`, \`parent_id\`, \`is_available\`, \`is_delete\`)`
      + ` select '${MENU_ID}', now(), now(), '审批加签', '${MENU_KEY}', 'F', 5, p.\`id\`, '1', '0'`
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
    this.addSql(`alter table \`sys_approval_log\` modify \`action\` ${LOG_ACTION_ENUM} not null;`);
  }

}
