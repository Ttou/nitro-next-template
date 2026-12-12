import { Migration } from '@mikro-orm/migrations';

/**
 * 审批 P2 数据归档清理：
 * - 实例增加 (status, updated_at) 索引，支撑按「已结束 + 超期」扫描
 * - 新增保留天数配置，0 表示不自动清理
 */
export class Migration20261212190000 extends Migration {

  override name = 'Migration20261212190000';

  override up(): void | Promise<void> {
    this.addSql(`alter table \`sys_approval_instance\` add index \`sys_approval_instance_status_updated_at_index\` (\`status\`, \`updated_at\`);`);

    this.addSql(
      `insert into \`sys_config\` (\`id\`, \`created_at\`, \`updated_at\`, \`config_name\`, \`config_key\`, \`config_value\`, \`is_builtin\`, \`is_available\`, \`is_delete\`, \`remark\`)`
      + ` select 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c62', now(), now(), '审批数据保留天数', 'sys.approval.archiveRetentionDays', '0', '1', '1', '0', '已结束审批数据的保留天数，超期后每天自动清理，0-不清理'`
      + ` where not exists (select 1 from \`sys_config\` where \`config_key\` = 'sys.approval.archiveRetentionDays');`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`delete from \`sys_config\` where \`config_key\` = 'sys.approval.archiveRetentionDays';`);
    this.addSql(`alter table \`sys_approval_instance\` drop index \`sys_approval_instance_status_updated_at_index\`;`);
  }

}
