import { Migration } from '@mikro-orm/migrations';

/** 抄送页面与按钮权限，固定 ID 与 seeder 的菜单树保持一致 */
const CC_MENU_ID = 'c4f1a7d8-3b62-7e58-9a24-6d1c8e5b2f90';
const CC_MENU_KEY = 'sys.menu.approval.cc';
const CC_BUTTON_ID = 'd8b6e3f1-5a72-7c49-8e15-3f2a9b7c6d04';
const CC_BUTTON_KEY = 'sys.menu.approval.cc.findPage';
const PARENT_KEY = 'sys.menu.approval';

/**
 * 审批抄送：新建抄送表、模板增加抄送人列，并补「抄送我的」菜单与分页按钮权限。
 *
 * 菜单按 menu_key 判重插入：已有环境由本迁移补齐，全新环境由 seeder 初始化。
 */
export class Migration20261211180000 extends Migration {

  override name = 'Migration20261211180000';

  override up(): void | Promise<void> {
    this.addSql(
      `create table if not exists \`sys_approval_cc\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`instance_id\` varchar(255) not null, \`user_id\` varchar(255) not null, \`is_read\` enum('0','1') not null default '0', primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`,
    );
    this.addSql(`alter table \`sys_approval_cc\` add index \`sys_approval_cc_user_id_is_read_index\` (\`user_id\`, \`is_read\`);`);
    this.addSql(`alter table \`sys_approval_cc\` add index \`sys_approval_cc_instance_id_index\` (\`instance_id\`);`);

    this.addSql(
      `alter table \`sys_approval_template\` add \`cc_user_ids\` json null;`,
    );

    // 新增「抄送我的」后，把「审批模板」顺延到第 5 位
    this.addSql(`update \`sys_menu\` set \`order_num\` = 5 where \`menu_key\` = 'sys.menu.approval.template';`);

    this.addSql(
      `insert into \`sys_menu\` (\`id\`, \`created_at\`, \`updated_at\`, \`menu_name\`, \`menu_key\`, \`menu_type\`, \`order_num\`, \`path\`, \`component\`, \`parent_id\`, \`is_available\`, \`is_cache\`, \`is_frame\`, \`is_visible\`, \`is_delete\`)`
      + ` select '${CC_MENU_ID}', now(), now(), '抄送我的', '${CC_MENU_KEY}', 'M', 4, 'cc', 'approval/cc', p.\`id\`, '1', '0', '0', '1', '0'`
      + ` from \`sys_menu\` p where p.\`menu_key\` = '${PARENT_KEY}'`
      + ` and not exists (select 1 from \`sys_menu\` where \`menu_key\` = '${CC_MENU_KEY}');`,
    );

    this.addSql(
      `insert into \`sys_menu\` (\`id\`, \`created_at\`, \`updated_at\`, \`menu_name\`, \`menu_key\`, \`menu_type\`, \`order_num\`, \`parent_id\`, \`is_available\`, \`is_delete\`)`
      + ` select '${CC_BUTTON_ID}', now(), now(), '抄送我的分页', '${CC_BUTTON_KEY}', 'F', 1, p.\`id\`, '1', '0'`
      + ` from \`sys_menu\` p where p.\`menu_key\` = '${CC_MENU_KEY}'`
      + ` and not exists (select 1 from \`sys_menu\` where \`menu_key\` = '${CC_BUTTON_KEY}');`,
    );

    for (const menuKey of [CC_MENU_KEY, CC_BUTTON_KEY]) {
      this.addSql(
        `insert ignore into \`rel_role_menu\` (\`role_id\`, \`menu_id\`)`
        + ` select r.\`id\`, m.\`id\` from \`sys_role\` r join \`sys_menu\` m on m.\`menu_key\` = '${menuKey}'`
        + ` where r.\`role_key\` in ('sys.role.admin', 'sys.role.user');`,
      );
    }
  }

  override down(): void | Promise<void> {
    for (const menuKey of [CC_BUTTON_KEY, CC_MENU_KEY]) {
      this.addSql(`delete rm from \`rel_role_menu\` rm join \`sys_menu\` m on m.\`id\` = rm.\`menu_id\` where m.\`menu_key\` = '${menuKey}';`);
      this.addSql(`delete from \`sys_menu\` where \`menu_key\` = '${menuKey}';`);
    }

    this.addSql(`update \`sys_menu\` set \`order_num\` = 4 where \`menu_key\` = 'sys.menu.approval.template';`);
    this.addSql(`alter table \`sys_approval_template\` drop column \`cc_user_ids\`;`);
    this.addSql(`drop table if exists \`sys_approval_cc\`;`);
  }

}
