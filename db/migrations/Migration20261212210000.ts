import { Migration } from '@mikro-orm/migrations';

/**
 * 审批流程设计器（阶段 B）：
 * - 实例增加 current_node_id，运行态按图推进时以节点 ID 为准
 * - 任务增加 node_id，节点统计与详情按图节点定位
 * - 两列均可空：旧实例 / 旧任务继续按 current_node_order、node_order 顺延
 */
export class Migration20261212210000 extends Migration {

  override name = 'Migration20261212210000';

  override up(): void | Promise<void> {
    this.addSql(`alter table \`sys_approval_instance\` add column \`current_node_id\` varchar(255) null after \`current_node_order\`;`);
    this.addSql(`alter table \`sys_approval_task\` add column \`node_id\` varchar(255) null after \`node_order\`;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table \`sys_approval_instance\` drop column \`current_node_id\`;`);
    this.addSql(`alter table \`sys_approval_task\` drop column \`node_id\`;`);
  }

}
