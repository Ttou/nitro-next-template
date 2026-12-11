import { Migration } from '@mikro-orm/migrations';

export class Migration20261211121856 extends Migration {

  override name = 'Migration20261211121856';

  override up(): void | Promise<void> {
    this.addSql(`create table \`sys_approval_instance\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`template_id\` varchar(255) not null, \`template_snapshot\` json not null, \`title\` varchar(128) not null, \`form_data\` json not null, \`applicant_id\` varchar(255) not null, \`applicant_dept_id\` varchar(255) null, \`status\` enum('PENDING','APPROVED','REJECTED','CANCELED') not null default 'PENDING', \`current_node_order\` int null, \`submitted_at\` datetime not null, \`finished_at\` datetime null, \`workflow_id\` varchar(255) null, \`workflow_status\` varchar(32) null, \`is_delete\` enum('0','1') not null default '0', primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`sys_approval_instance\` add index \`sys_approval_instance_template_id_index\` (\`template_id\`);`);
    this.addSql(`alter table \`sys_approval_instance\` add unique \`sys_approval_instance_workflow_id_unique\` (\`workflow_id\`);`);
    this.addSql(`alter table \`sys_approval_instance\` add index \`sys_approval_instance_status_current_node_order_index\` (\`status\`, \`current_node_order\`);`);
    this.addSql(`alter table \`sys_approval_instance\` add index \`sys_approval_instance_applicant_id_status_index\` (\`applicant_id\`, \`status\`);`);

    this.addSql(`create table \`sys_approval_log\` (\`id\` varchar(36) not null, \`instance_id\` varchar(255) not null, \`task_id\` varchar(255) null, \`operator_id\` varchar(255) not null, \`action\` enum('SUBMIT','APPROVE','REJECT','CANCEL','TRANSFER','CC') not null, \`detail\` json null, \`created_at\` datetime not null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`sys_approval_log\` add index \`sys_approval_log_instance_id_created_at_index\` (\`instance_id\`, \`created_at\`);`);

    this.addSql(`create table \`sys_approval_task\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`instance_id\` varchar(255) not null, \`node_order\` int not null, \`node_name\` varchar(64) not null, \`approver_id\` varchar(255) not null, \`status\` enum('PENDING','APPROVED','REJECTED','SKIPPED','CANCELED') not null default 'PENDING', \`comment\` varchar(500) null, \`acted_at\` datetime null, \`from_task_id\` varchar(255) null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`sys_approval_task\` add index \`sys_approval_task_instance_id_node_order_index\` (\`instance_id\`, \`node_order\`);`);
    this.addSql(`alter table \`sys_approval_task\` add index \`sys_approval_task_approver_id_status_index\` (\`approver_id\`, \`status\`);`);

    this.addSql(`create table \`sys_approval_template\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`template_key\` varchar(64) not null, \`template_name\` varchar(64) not null, \`category\` varchar(32) not null, \`icon\` varchar(64) null, \`form_schema\` json not null, \`version\` int not null default 1, \`is_available\` enum('0','1') not null default '1', \`is_delete\` enum('0','1') not null default '0', \`remark\` varchar(255) null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`sys_approval_template\` add unique \`sys_approval_template_template_key_unique\` (\`template_key\`);`);

    this.addSql(`create table \`sys_approval_template_node\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`template_id\` varchar(255) not null, \`node_order\` int not null, \`node_name\` varchar(64) not null, \`approver_type\` enum('USER','ROLE','DEPT_LEADER','SELF_SELECT') not null, \`approver_values\` json not null, \`multi_mode\` enum('ANY','ALL') not null default 'ANY', \`allow_transfer\` enum('0','1') not null default '0', primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`sys_approval_template_node\` add index \`sys_approval_template_node_template_id_index\` (\`template_id\`);`);
    this.addSql(`alter table \`sys_approval_template_node\` add unique \`sys_approval_template_node_template_id_node_order_unique\` (\`template_id\`, \`node_order\`);`);
  }

  override down(): void | Promise<void> {
    this.addSql(`drop table if exists \`sys_approval_instance\`;`);
    this.addSql(`drop table if exists \`sys_approval_log\`;`);
    this.addSql(`drop table if exists \`sys_approval_task\`;`);
    this.addSql(`drop table if exists \`sys_approval_template\`;`);
    this.addSql(`drop table if exists \`sys_approval_template_node\`;`);
  }

}
