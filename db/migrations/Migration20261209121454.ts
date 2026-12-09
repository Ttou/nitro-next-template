import { Migration } from '@mikro-orm/migrations';

export class Migration20261209121454 extends Migration {

  override name = 'Migration20261209121454';

  override up(): void | Promise<void> {
    this.addSql(`create table \`sys_job\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`job_name\` varchar(255) not null, \`job_key\` varchar(255) not null, \`cron_expression\` varchar(255) not null, \`is_available\` enum('0','1') not null, \`is_delete\` enum('0','1') not null default '0', \`remark\` varchar(255) null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`sys_job\` add index \`sys_job_job_key_index\` (\`job_key\`);`);
    this.addSql(`alter table \`sys_job\` add index \`sys_job_is_delete_index\` (\`is_delete\`);`);

    this.addSql(`create table \`sys_job_log\` (\`id\` varchar(36) not null, \`job_id\` varchar(255) not null, \`job_name\` varchar(255) not null, \`job_key\` varchar(255) not null, \`trigger_type\` enum('auto','manual') not null, \`status\` enum('success','fail') not null, \`message\` text null, \`error_msg\` text null, \`trigger_by\` varchar(255) null, \`started_at\` datetime not null, \`ended_at\` datetime null, \`cost_time\` int not null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`sys_job_log\` add index \`sys_job_log_job_id_index\` (\`job_id\`);`);
    this.addSql(`alter table \`sys_job_log\` add index \`sys_job_log_started_at_index\` (\`started_at\`);`);
  }

  override down(): void | Promise<void> {
    this.addSql(`drop table if exists \`sys_job\`;`);
    this.addSql(`drop table if exists \`sys_job_log\`;`);
  }

}
