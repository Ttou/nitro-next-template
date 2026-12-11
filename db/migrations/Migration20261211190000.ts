import { Migration } from '@mikro-orm/migrations';

/** 失败实例重试按钮：挂在「我的申请」页面下，仅管理员可见 */
const MENU_ID = 'e2c9b4d7-6f18-7a35-8b20-4d7e1c9a5f63';
const MENU_KEY = 'sys.menu.approval.instance.retry';
const PARENT_KEY = 'sys.menu.approval.instance';

/**
 * 审批失败实例重试权限（数据迁移）：已有环境按 menu_key 判重插入，全新环境由 seeder 初始化。
 *
 * retry 属于运维能力，只授予管理员角色；普通用户仍可正常发起与处理审批。
 */
export class Migration20261211190000 extends Migration {

  override name = 'Migration20261211190000';

  override up(): void | Promise<void> {
    this.addSql(
      `insert into \`sys_menu\` (\`id\`, \`created_at\`, \`updated_at\`, \`menu_name\`, \`menu_key\`, \`menu_type\`, \`order_num\`, \`parent_id\`, \`is_available\`, \`is_delete\`)`
      + ` select '${MENU_ID}', now(), now(), '审批实例重试', '${MENU_KEY}', 'F', 5, p.\`id\`, '1', '0'`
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
