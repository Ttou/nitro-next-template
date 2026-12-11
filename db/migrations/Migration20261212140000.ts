import { Migration } from '@mikro-orm/migrations';

/**
 * 部门负责人：供审批节点「部门主管」按发起人部门向上查找。
 */
export class Migration20261212140000 extends Migration {

  override name = 'Migration20261212140000';

  override up(): void | Promise<void> {
    this.addSql(`alter table \`sys_dept\` add \`leader_user_id\` varchar(255) null;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table \`sys_dept\` drop column \`leader_user_id\`;`);
  }

}
