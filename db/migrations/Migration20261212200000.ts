import { Migration } from '@mikro-orm/migrations';

/**
 * 审批流程设计器（阶段 A）：
 * - 模板增加 flow_graph，用于保存 Vue Flow 画布（节点位置 / 连线 / 视口）
 * - 运行时仍以 sys_approval_template_node 为准，列可为空以兼容历史模板
 */
export class Migration20261212200000 extends Migration {

  override name = 'Migration20261212200000';

  override up(): void | Promise<void> {
    this.addSql(`alter table \`sys_approval_template\` add column \`flow_graph\` json null after \`form_schema\`;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table \`sys_approval_template\` drop column \`flow_graph\`;`);
  }

}
