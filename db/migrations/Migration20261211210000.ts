import { Migration } from '@mikro-orm/migrations';

/**
 * 审批节点条件：按表单值决定节点是否参与审批。
 *
 * 生成迁移里带出的 `nest_workflows_*` / `__drizzle_migrations` 删除语句由库或其它工具管理，
 * 与本次变更无关，已剔除。
 */
export class Migration20261211210000 extends Migration {

  override name = 'Migration20261211210000';

  override up(): void | Promise<void> {
    this.addSql(`alter table \`sys_approval_template_node\` add \`condition\` json null;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table \`sys_approval_template_node\` drop column \`condition\`;`);
  }

}
