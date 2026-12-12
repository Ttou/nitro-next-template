import { Migration } from '@mikro-orm/migrations';

/**
 * 审批 P2 索引补强：
 * - 实例：我的申请按 (applicant_id, created_at)、统计按 (status, submitted_at)
 * - 任务：待办 / 已办按 (approver_id, status, created_at)
 * - 日志：详情按 task_id 反查
 * - 抄送：按 (instance_id, user_id) 定位
 */
export class Migration20261212170000 extends Migration {

  override name = 'Migration20261212170000';

  override up(): void | Promise<void> {
    this.addSql(`alter table \`sys_approval_instance\` add index \`sys_approval_instance_applicant_id_created_at_index\` (\`applicant_id\`, \`created_at\`);`);
    this.addSql(`alter table \`sys_approval_instance\` add index \`sys_approval_instance_status_submitted_at_index\` (\`status\`, \`submitted_at\`);`);
    this.addSql(`alter table \`sys_approval_task\` add index \`sys_approval_task_approver_id_status_created_at_index\` (\`approver_id\`, \`status\`, \`created_at\`);`);
    this.addSql(`alter table \`sys_approval_log\` add index \`sys_approval_log_task_id_index\` (\`task_id\`);`);
    this.addSql(`alter table \`sys_approval_cc\` add index \`sys_approval_cc_instance_id_user_id_index\` (\`instance_id\`, \`user_id\`);`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table \`sys_approval_cc\` drop index \`sys_approval_cc_instance_id_user_id_index\`;`);
    this.addSql(`alter table \`sys_approval_log\` drop index \`sys_approval_log_task_id_index\`;`);
    this.addSql(`alter table \`sys_approval_task\` drop index \`sys_approval_task_approver_id_status_created_at_index\`;`);
    this.addSql(`alter table \`sys_approval_instance\` drop index \`sys_approval_instance_status_submitted_at_index\`;`);
    this.addSql(`alter table \`sys_approval_instance\` drop index \`sys_approval_instance_applicant_id_created_at_index\`;`);
  }

}
