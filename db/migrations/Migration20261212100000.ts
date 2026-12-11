import { Migration } from '@mikro-orm/migrations';

/**
 * 驳回后重新提交：新实例记录来源实例 ID，便于追溯。
 *
 * 生成迁移里带出的 `nest_workflows_*` / `__drizzle_migrations` 删除语句由库或其它工具管理，
 * 与本次变更无关，已剔除。
 */
export class Migration20261212100000 extends Migration {

  override name = 'Migration20261212100000';

  override up(): void | Promise<void> {
    this.addSql(`alter table \`sys_approval_instance\` add \`resubmit_from_id\` varchar(255) null;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table \`sys_approval_instance\` drop column \`resubmit_from_id\`;`);
  }

}
