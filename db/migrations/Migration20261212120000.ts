import { Migration } from '@mikro-orm/migrations';

/** 审批效率统计页面：挂在「审批管理」目录下，默认仅管理员角色可见 */
const MENU_ID = 'c4e8f2a1-7d36-7c94-9b52-6a1e3d8f0b27';
const MENU_KEY = 'sys.menu.approval.statistics';
const PARENT_KEY = 'sys.menu.approval';

/**
 * 审批效率统计菜单（数据迁移）：已有环境按 menu_key 判重插入，全新环境由 seeder 初始化。
 */
export class Migration20261212120000 extends Migration {

  override name = 'Migration20261212120000';

  override up(): void | Promise<void> {
    this.addSql(
      `insert into \`sys_menu\` (\`id\`, \`created_at\`, \`updated_at\`, \`menu_name\`, \`menu_key\`, \`menu_type\`, \`order_num\`, \`parent_id\`, \`path\`, \`component\`, \`is_available\`, \`is_delete\`, \`is_cache\`, \`is_frame\`, \`is_visible\`)`
      + ` select '${MENU_ID}', now(), now(), '审批效率统计', '${MENU_KEY}', 'C', 6, p.\`id\`, 'statistics', 'approval/statistics', '1', '0', '0', '0', '1'`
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
