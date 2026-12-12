import { Migration } from '@mikro-orm/migrations';

/** 全部审批按钮菜单：挂在「我的申请」页面下，仅授予管理员 */
const MENU_ID = 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c55';
const MENU_KEY = 'sys.menu.approval.instance.findAll';
const PARENT_KEY = 'sys.menu.approval.instance';

/**
 * 审批 P1 迁移：
 * - 转交开关默认放开，并回填历史节点，避免上线后历史模板突然不能转交
 * - 已软删模板的 templateKey 改名，释放原标识给后续新建模板复用
 * - 新增「全部审批」权限按钮，仅授予管理员
 */
export class Migration20261212160000 extends Migration {

  override name = 'Migration20261212160000';

  override up(): void | Promise<void> {
    this.addSql(`alter table \`sys_approval_template_node\` modify \`allow_transfer\` enum('0','1') not null default '1';`);
    this.addSql(`update \`sys_approval_template_node\` set \`allow_transfer\` = '1' where \`allow_transfer\` = '0';`);

    // 历史软删模板仍占用原 templateKey，改名后释放唯一索引
    this.addSql(
      `update \`sys_approval_template\` set \`template_key\` = concat('del:', \`id\`)`
      + ` where \`is_delete\` = '1' and \`template_key\` not like 'del:%';`,
    );

    this.addSql(
      `insert into \`sys_menu\` (\`id\`, \`created_at\`, \`updated_at\`, \`menu_name\`, \`menu_key\`, \`menu_type\`, \`order_num\`, \`parent_id\`, \`is_available\`, \`is_delete\`)`
      + ` select '${MENU_ID}', now(), now(), '全部审批', '${MENU_KEY}', 'F', 6, p.\`id\`, '1', '0'`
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
    this.addSql(`alter table \`sys_approval_template_node\` modify \`allow_transfer\` enum('0','1') not null default '0';`);
  }

}
