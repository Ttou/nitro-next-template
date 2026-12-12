import { Migration } from '@mikro-orm/migrations';

/** 「审批催办」按钮菜单：挂在「我的申请」页面下，仅授予管理员 */
const REMIND_MENU_ID = 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c56';
const REMIND_MENU_KEY = 'sys.menu.approval.instance.remind';
const INSTANCE_MENU_KEY = 'sys.menu.approval.instance';

/** 审批模板分类字典：类型 + 预置分类项 */
const CATEGORY_DICT_TYPE = 'approval_category';
const CATEGORY_DICT_TYPE_ID = 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c57';
const CATEGORY_DICT_ITEMS = [
  { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c58', label: '人事', value: 'hr' },
  { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c59', label: '财务', value: 'finance' },
  { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c5a', label: 'IT', value: 'it' },
  { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c5b', label: '行政', value: 'admin' },
  { id: 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c5c', label: '其他', value: 'other' },
];

/**
 * 审批 P2 功能与体验迁移：
 * - 任务补转交来源 / 加签标记 / 加签操作人，支撑详情审计与加签展示
 * - 新增提醒间隔与提醒次数配置，工作流按配置动态提醒并在超次后升级
 * - 新增「审批催办」按钮权限，仅授予管理员
 * - 新增模板分类字典 approval_category，模板分类改为字典下拉
 */
export class Migration20261212180000 extends Migration {

  override name = 'Migration20261212180000';

  override up(): void | Promise<void> {
    this.addSql(`alter table \`sys_approval_task\` add column \`transfer_from_id\` varchar(255) null;`);
    this.addSql(`alter table \`sys_approval_task\` add column \`is_added_signer\` enum('YES','NO') not null default 'NO';`);
    this.addSql(`alter table \`sys_approval_task\` add column \`added_by_user_id\` varchar(255) null;`);

    this.addSql(
      `insert into \`sys_config\` (\`id\`, \`created_at\`, \`updated_at\`, \`config_name\`, \`config_key\`, \`config_value\`, \`is_builtin\`, \`is_available\`, \`is_delete\`, \`remark\`)`
      + ` select 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c60', now(), now(), '审批超时提醒间隔（小时）', 'sys.approval.reminderIntervalHours', '24', '1', '1', '0', '审批节点等待超过该小时数后提醒一次'`
      + ` where not exists (select 1 from \`sys_config\` where \`config_key\` = 'sys.approval.reminderIntervalHours');`,
    );
    this.addSql(
      `insert into \`sys_config\` (\`id\`, \`created_at\`, \`updated_at\`, \`config_name\`, \`config_key\`, \`config_value\`, \`is_builtin\`, \`is_available\`, \`is_delete\`, \`remark\`)`
      + ` select 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c61', now(), now(), '审批超时提醒次数', 'sys.approval.reminderMaxCount', '3', '1', '1', '0', '超过该次数后升级通知管理员，0-不提醒'`
      + ` where not exists (select 1 from \`sys_config\` where \`config_key\` = 'sys.approval.reminderMaxCount');`,
    );

    this.addSql(
      `insert into \`sys_menu\` (\`id\`, \`created_at\`, \`updated_at\`, \`menu_name\`, \`menu_key\`, \`menu_type\`, \`order_num\`, \`parent_id\`, \`is_available\`, \`is_delete\`)`
      + ` select '${REMIND_MENU_ID}', now(), now(), '审批催办', '${REMIND_MENU_KEY}', 'F', 7, p.\`id\`, '1', '0'`
      + ` from \`sys_menu\` p where p.\`menu_key\` = '${INSTANCE_MENU_KEY}'`
      + ` and not exists (select 1 from \`sys_menu\` where \`menu_key\` = '${REMIND_MENU_KEY}');`,
    );

    this.addSql(
      `insert ignore into \`rel_role_menu\` (\`role_id\`, \`menu_id\`)`
      + ` select r.\`id\`, m.\`id\` from \`sys_role\` r join \`sys_menu\` m on m.\`menu_key\` = '${REMIND_MENU_KEY}'`
      + ` where r.\`role_key\` = 'sys.role.admin';`,
    );

    this.addSql(
      `insert into \`sys_dict_type\` (\`id\`, \`created_at\`, \`updated_at\`, \`dict_name\`, \`dict_type\`, \`is_available\`, \`is_delete\`)`
      + ` select '${CATEGORY_DICT_TYPE_ID}', now(), now(), '审批模板分类', '${CATEGORY_DICT_TYPE}', '1', '0'`
      + ` where not exists (select 1 from \`sys_dict_type\` where \`dict_type\` = '${CATEGORY_DICT_TYPE}');`,
    );

    for (const item of CATEGORY_DICT_ITEMS) {
      this.addSql(
        `insert into \`sys_dict_data\` (\`id\`, \`created_at\`, \`updated_at\`, \`dict_label\`, \`dict_value\`, \`dict_type\`, \`is_available\`, \`is_delete\`)`
        + ` select '${item.id}', now(), now(), '${item.label}', '${item.value}', '${CATEGORY_DICT_TYPE}', '1', '0'`
        + ` where not exists (select 1 from \`sys_dict_data\` where \`dict_type\` = '${CATEGORY_DICT_TYPE}' and \`dict_value\` = '${item.value}');`,
      );
    }

    this.addSql(
      `update \`sys_dict_data\` set \`is_delete\` = '0', \`is_available\` = '1'`
      + ` where \`dict_type\` = '${CATEGORY_DICT_TYPE}'`
      + ` and \`dict_value\` in (${CATEGORY_DICT_ITEMS.map(item => `'${item.value}'`).join(', ')});`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`delete from \`sys_dict_data\` where \`dict_type\` = '${CATEGORY_DICT_TYPE}';`);
    this.addSql(`delete from \`sys_dict_type\` where \`dict_type\` = '${CATEGORY_DICT_TYPE}';`);
    this.addSql(`delete rm from \`rel_role_menu\` rm join \`sys_menu\` m on m.\`id\` = rm.\`menu_id\` where m.\`menu_key\` = '${REMIND_MENU_KEY}';`);
    this.addSql(`delete from \`sys_menu\` where \`menu_key\` = '${REMIND_MENU_KEY}';`);
    this.addSql(`delete from \`sys_config\` where \`config_key\` in ('sys.approval.reminderIntervalHours', 'sys.approval.reminderMaxCount');`);
    this.addSql(`alter table \`sys_approval_task\` drop column \`added_by_user_id\`;`);
    this.addSql(`alter table \`sys_approval_task\` drop column \`is_added_signer\`;`);
    this.addSql(`alter table \`sys_approval_task\` drop column \`transfer_from_id\`;`);
  }

}
