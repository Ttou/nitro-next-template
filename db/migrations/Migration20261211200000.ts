import { Migration } from '@mikro-orm/migrations';

const OLD_TYPES = `enum('resetPassword', 'userCreated', 'verifyEmail', 'test')`;
const NEW_TYPES = `enum('resetPassword', 'userCreated', 'verifyEmail', 'test', 'approvalTodo', 'approvalResult', 'approvalReminder')`;

/**
 * 邮件类型枚举补充审批通知：表上的 enum 由建表语句固定，新增邮件类型必须同步改列。
 *
 * 新值追加在末尾，避免打乱已有记录在枚举中的位置。
 */
export class Migration20261211200000 extends Migration {

  override name = 'Migration20261211200000';

  override up(): void | Promise<void> {
    this.addSql(`alter table \`sys_mail_log\` modify \`mail_type\` ${NEW_TYPES} not null;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`delete from \`sys_mail_log\` where \`mail_type\` in ('approvalTodo', 'approvalResult', 'approvalReminder');`);
    this.addSql(`alter table \`sys_mail_log\` modify \`mail_type\` ${OLD_TYPES} not null;`);
  }

}
