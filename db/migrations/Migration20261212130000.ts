import { Migration } from '@mikro-orm/migrations';

/**
 * 周期性审批：模板新增启用开关、cron 与发起人。
 *
 * 生成迁移里带出的 `nest_workflows_*` / `__drizzle_migrations` 删除语句由库或其它工具管理，
 * 与本次变更无关，已剔除。
 */
export class Migration20261212130000 extends Migration {

  override name = 'Migration20261212130000';

  override up(): void | Promise<void> {
    this.addSql(`alter table \`sys_approval_template\` add \`periodic_enabled\` enum('0', '1') not null default '0';`);
    this.addSql(`alter table \`sys_approval_template\` add \`periodic_cron\` varchar(64) null;`);
    this.addSql(`alter table \`sys_approval_template\` add \`periodic_applicant_id\` varchar(255) null;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table \`sys_approval_template\` drop column \`periodic_applicant_id\`;`);
    this.addSql(`alter table \`sys_approval_template\` drop column \`periodic_cron\`;`);
    this.addSql(`alter table \`sys_approval_template\` drop column \`periodic_enabled\`;`);
  }

}
