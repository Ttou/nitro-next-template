import { Migration } from '@mikro-orm/migrations';

/**
 * 审批 P0 修复：
 * - 日志动作新增 SKIP_NODE（无人可审节点自动跳过）
 * - 任务表增加 (instance_id, node_order, approver_id) 唯一索引，兜底并发加签 / 改派
 */
export class Migration20261212053129 extends Migration {

  override name = 'Migration20261212053129';

  override up(): void | Promise<void> {
    this.addSql(`alter table \`sys_approval_log\` modify \`action\` enum('SUBMIT','APPROVE','REJECT','CANCEL','TRANSFER','CC','ADD_SIGNER','SKIP_NODE') not null;`);
    this.addSql(`alter table \`sys_approval_task\` add unique \`sys_approval_task_instance_id_node_order_approver_id_unique\` (\`instance_id\`, \`node_order\`, \`approver_id\`);`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table \`sys_approval_task\` drop index \`sys_approval_task_instance_id_node_order_approver_id_unique\`;`);
    this.addSql(`alter table \`sys_approval_log\` modify \`action\` enum('SUBMIT','APPROVE','REJECT','CANCEL','TRANSFER','CC','ADD_SIGNER') not null;`);
  }

}
