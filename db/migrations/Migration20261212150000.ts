import { Migration } from '@mikro-orm/migrations';

/** 审批委托页面：挂在「审批管理」目录下，默认仅管理员角色可见 */
const MENU_ID = 'd2f6b8c4-1a97-7e35-9c60-4b8d3f2a6e19';
const MENU_KEY = 'sys.menu.approval.delegation';
const PARENT_KEY = 'sys.menu.approval';

const BUTTON_IDS = {
  findPage: 'e3b9d1a5-7c48-7f26-8a13-5d9e0c4b2f67',
  create: 'f4c8e2b6-3d19-7a57-9b24-6e1f5d8c3a70',
  update: 'a5d9f3c7-4e28-7b68-8c35-7f2a6e9d4b81',
  remove: 'b6e1a4d8-5f39-7c79-9d46-8a3b7f0e5c92',
};

/**
 * 审批委托：新增委托规则表、任务上的委托来源字段，并补充页面与按钮权限。
 *
 * 已有环境按 menu_key 判重插入，全新环境由 seeder 初始化。
 */
export class Migration20261212150000 extends Migration {

  override name = 'Migration20261212150000';

  override up(): void | Promise<void> {
    this.addSql(`create table \`sys_approval_delegation\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`delegator_id\` varchar(255) not null, \`delegate_id\` varchar(255) not null, \`begin_time\` datetime not null, \`end_time\` datetime not null, \`is_available\` enum('0','1') not null default '1', \`remark\` varchar(200) null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`sys_approval_delegation\` add index \`sys_approval_delegation_delegator_id_is_available_index\` (\`delegator_id\`, \`is_available\`);`);

    this.addSql(`alter table \`sys_approval_task\` add \`origin_approver_id\` varchar(255) null;`);

    this.addSql(
      `insert into \`sys_menu\` (\`id\`, \`created_at\`, \`updated_at\`, \`menu_name\`, \`menu_key\`, \`menu_type\`, \`order_num\`, \`parent_id\`, \`path\`, \`component\`, \`is_available\`, \`is_delete\`, \`is_cache\`, \`is_frame\`, \`is_visible\`)`
      + ` select '${MENU_ID}', now(), now(), '审批委托', '${MENU_KEY}', 'C', 7, p.\`id\`, 'delegation', 'approval/delegation', '1', '0', '0', '0', '1'`
      + ` from \`sys_menu\` p where p.\`menu_key\` = '${PARENT_KEY}'`
      + ` and not exists (select 1 from \`sys_menu\` where \`menu_key\` = '${MENU_KEY}');`,
    );

    const buttons: Array<{ id: string, name: string, key: string, order: number }> = [
      { id: BUTTON_IDS.findPage, name: '审批委托分页', key: 'sys.menu.approval.delegation.findPage', order: 1 },
      { id: BUTTON_IDS.create, name: '审批委托新增', key: 'sys.menu.approval.delegation.create', order: 2 },
      { id: BUTTON_IDS.update, name: '审批委托编辑', key: 'sys.menu.approval.delegation.update', order: 3 },
      { id: BUTTON_IDS.remove, name: '审批委托删除', key: 'sys.menu.approval.delegation.remove', order: 4 },
    ];

    for (const item of buttons) {
      this.addSql(
        `insert into \`sys_menu\` (\`id\`, \`created_at\`, \`updated_at\`, \`menu_name\`, \`menu_key\`, \`menu_type\`, \`order_num\`, \`parent_id\`, \`is_available\`, \`is_delete\`)`
        + ` select '${item.id}', now(), now(), '${item.name}', '${item.key}', 'F', ${item.order}, p.\`id\`, '1', '0'`
        + ` from \`sys_menu\` p where p.\`menu_key\` = '${MENU_KEY}'`
        + ` and not exists (select 1 from \`sys_menu\` where \`menu_key\` = '${item.key}');`,
      );
    }

    this.addSql(
      `insert ignore into \`rel_role_menu\` (\`role_id\`, \`menu_id\`)`
      + ` select r.\`id\`, m.\`id\` from \`sys_role\` r join \`sys_menu\` m on m.\`menu_key\` like 'sys.menu.approval.delegation%'`
      + ` where r.\`role_key\` = 'sys.role.admin';`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`delete rm from \`rel_role_menu\` rm join \`sys_menu\` m on m.\`id\` = rm.\`menu_id\` where m.\`menu_key\` like 'sys.menu.approval.delegation%';`);
    this.addSql(`delete from \`sys_menu\` where \`menu_key\` like 'sys.menu.approval.delegation%';`);
    this.addSql(`alter table \`sys_approval_task\` drop column \`origin_approver_id\`;`);
    this.addSql(`drop table if exists \`sys_approval_delegation\`;`);
  }

}
