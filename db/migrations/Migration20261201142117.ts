import { Migration } from '@mikro-orm/migrations';

export class Migration20261201142117 extends Migration {

  override name = 'Migration20261201142117';

  override up(): void | Promise<void> {
    this.addSql(`create table \`sys_config\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`config_key\` varchar(255) not null, \`config_name\` varchar(255) not null, \`config_value\` varchar(255) not null, \`is_builtin\` enum('0','1') not null, \`is_available\` enum('0','1') not null, \`is_delete\` enum('0','1') not null default '0', \`remark\` varchar(255) null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`sys_config\` add unique \`sys_config_config_key_unique\` (\`config_key\`);`);

    this.addSql(`create table \`sys_dept\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`parent_id\` varchar(255) null, \`dept_key\` varchar(255) not null, \`dept_name\` varchar(255) not null, \`is_available\` enum('0','1') not null, \`is_delete\` enum('0','1') not null default '0', \`remark\` varchar(255) null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`sys_dept\` add unique \`sys_dept_dept_key_unique\` (\`dept_key\`);`);

    this.addSql(`create table \`sys_dict_data\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`dict_label\` varchar(255) not null, \`dict_value\` varchar(255) not null, \`dict_type\` varchar(255) not null, \`is_available\` enum('0','1') not null, \`is_delete\` enum('0','1') not null default '0', \`remark\` varchar(255) null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`sys_dict_data\` add index \`sys_dict_data_dict_type_dict_value_index\` (\`dict_type\`, \`dict_value\`);`);

    this.addSql(`create table \`sys_dict_type\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`dict_name\` varchar(255) not null, \`dict_type\` varchar(255) not null, \`is_available\` enum('0','1') not null, \`is_delete\` enum('0','1') not null default '0', \`remark\` varchar(255) null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);

    this.addSql(`create table \`sys_login_log\` (\`id\` varchar(36) not null, \`ip\` varchar(255) not null, \`location\` varchar(255) not null, \`user_name\` varchar(255) not null, \`user_agent\` text not null, \`token\` varchar(255) null, \`status\` int not null, \`error_msg\` text null, \`operate_time\` datetime not null, \`cost_time\` int not null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);

    this.addSql(`create table \`sys_mail_log\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`mail_type\` enum('resetPassword','userCreated','verifyEmail','test') not null, \`to_address\` text not null, \`cc_address\` text null, \`bcc_address\` text null, \`subject\` varchar(255) null, \`template\` varchar(255) not null, \`status\` enum('queued','sending','sent','failed') not null, \`attempts\` int not null default 0, \`message_id\` varchar(255) null, \`provider_message_id\` varchar(255) null, \`error_msg\` text null, \`biz_type\` varchar(255) null, \`biz_id\` varchar(255) null, \`sent_at\` datetime null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`sys_mail_log\` add index \`sys_mail_log_mail_type_index\` (\`mail_type\`);`);
    this.addSql(`alter table \`sys_mail_log\` add index \`sys_mail_log_status_index\` (\`status\`);`);

    this.addSql(`create table \`sys_menu\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`parent_id\` varchar(255) null, \`menu_name\` varchar(255) not null, \`menu_key\` varchar(255) not null, \`menu_type\` enum('C','F','M') not null, \`order_num\` int not null, \`path\` varchar(255) null, \`component\` varchar(255) null, \`redirect\` varchar(255) null, \`icon\` varchar(255) null, \`is_available\` enum('0','1') not null, \`is_delete\` enum('0','1') not null default '0', \`is_cache\` enum('0','1') null, \`is_frame\` enum('0','1') null, \`is_visible\` enum('0','1') null, \`remark\` varchar(255) null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`sys_menu\` add unique \`sys_menu_menu_key_unique\` (\`menu_key\`);`);

    this.addSql(`create table \`sys_notice\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`notice_title\` varchar(255) not null, \`notice_type\` enum('1','2') not null, \`notice_content\` text not null, \`status\` enum('0','1') not null default '0', \`is_delete\` enum('0','1') not null default '0', \`remark\` varchar(255) null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);

    this.addSql(`create table \`sys_notice_read\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`user_id\` varchar(255) not null, \`notice_id\` varchar(255) not null, \`read_at\` datetime not null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`sys_notice_read\` add index \`sys_notice_read_user_id_index\` (\`user_id\`);`);
    this.addSql(`alter table \`sys_notice_read\` add index \`sys_notice_read_notice_id_index\` (\`notice_id\`);`);
    this.addSql(`alter table \`sys_notice_read\` add unique \`sys_notice_read_user_id_notice_id_unique\` (\`user_id\`, \`notice_id\`);`);

    this.addSql(`create table \`sys_oper_log\` (\`id\` varchar(36) not null, \`title\` varchar(255) not null, \`business_type\` enum('0','1','2','3','4','5','6','7','8','9') not null, \`method\` varchar(255) not null, \`request_method\` varchar(255) not null, \`oper_name\` varchar(255) not null, \`oper_url\` varchar(255) not null, \`oper_ip\` varchar(255) not null, \`location\` varchar(255) not null, \`oper_param\` text null, \`status\` int not null, \`error_msg\` text null, \`operate_time\` datetime not null, \`cost_time\` int not null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);

    this.addSql(`create table \`sys_password_history\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`user_id\` varchar(255) not null, \`password_hash\` varchar(255) not null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`sys_password_history\` add index \`sys_password_history_user_id_created_at_index\` (\`user_id\`, \`created_at\`);`);

    this.addSql(`create table \`sys_post\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`post_key\` varchar(255) not null, \`post_name\` varchar(255) not null, \`is_available\` enum('0','1') not null, \`is_delete\` enum('0','1') not null default '0', \`remark\` varchar(255) null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`sys_post\` add unique \`sys_post_post_key_unique\` (\`post_key\`);`);

    this.addSql(`create table \`sys_role\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`role_key\` varchar(255) not null, \`role_name\` varchar(255) not null, \`data_scope\` enum('all','custom','dept','deptAndChild','self') not null default 'all', \`is_available\` enum('0','1') not null, \`is_delete\` enum('0','1') not null default '0', \`remark\` varchar(255) null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`sys_role\` add unique \`sys_role_role_key_unique\` (\`role_key\`);`);

    this.addSql(`create table \`rel_role_menu\` (\`role_id\` varchar(36) not null, \`menu_id\` varchar(36) not null, primary key (\`role_id\`, \`menu_id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`rel_role_menu\` add index \`rel_role_menu_role_id_index\` (\`role_id\`);`);
    this.addSql(`alter table \`rel_role_menu\` add index \`rel_role_menu_menu_id_index\` (\`menu_id\`);`);

    this.addSql(`create table \`rel_role_dept\` (\`role_id\` varchar(36) not null, \`dept_id\` varchar(36) not null, primary key (\`role_id\`, \`dept_id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`rel_role_dept\` add index \`rel_role_dept_role_id_index\` (\`role_id\`);`);
    this.addSql(`alter table \`rel_role_dept\` add index \`rel_role_dept_dept_id_index\` (\`dept_id\`);`);

    this.addSql(`create table \`sys_storage_file\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`key\` varchar(255) not null, \`visibility\` enum('public','private') not null, \`biz\` enum('avatars','images','documents','attachments') not null, \`original_name\` varchar(255) not null, \`content_type\` varchar(255) not null, \`size\` int not null, \`owner_id\` varchar(255) not null, \`hash\` varchar(64) null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`sys_storage_file\` add unique \`sys_storage_file_key_unique\` (\`key\`);`);
    this.addSql(`alter table \`sys_storage_file\` add index \`sys_storage_file_owner_id_index\` (\`owner_id\`);`);
    this.addSql(`alter table \`sys_storage_file\` add index \`sys_storage_file_hash_index\` (\`hash\`);`);

    this.addSql(`create table \`sys_user\` (\`id\` varchar(36) not null, \`create_by\` varchar(255) null, \`created_at\` datetime not null, \`update_by\` varchar(255) null, \`updated_at\` datetime not null, \`user_name\` varchar(255) not null, \`nick_name\` varchar(255) not null, \`password\` varchar(255) not null, \`password_updated_at\` datetime null, \`email\` varchar(255) null, \`phone\` varchar(255) null, \`sex\` varchar(255) null, \`avatar\` varchar(255) null, \`is_available\` enum('0','1') not null, \`is_email_verified\` enum('0','1') not null default '1', \`is_delete\` enum('0','1') not null, \`remark\` varchar(255) null, primary key (\`id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`sys_user\` add unique \`sys_user_user_name_unique\` (\`user_name\`);`);

    this.addSql(`create table \`rel_user_role\` (\`user_id\` varchar(36) not null, \`role_id\` varchar(36) not null, primary key (\`user_id\`, \`role_id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`rel_user_role\` add index \`rel_user_role_user_id_index\` (\`user_id\`);`);
    this.addSql(`alter table \`rel_user_role\` add index \`rel_user_role_role_id_index\` (\`role_id\`);`);

    this.addSql(`create table \`rel_user_post\` (\`user_id\` varchar(36) not null, \`post_id\` varchar(36) not null, primary key (\`user_id\`, \`post_id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`rel_user_post\` add index \`rel_user_post_user_id_index\` (\`user_id\`);`);
    this.addSql(`alter table \`rel_user_post\` add index \`rel_user_post_post_id_index\` (\`post_id\`);`);

    this.addSql(`create table \`rel_user_dept\` (\`user_id\` varchar(36) not null, \`dept_id\` varchar(36) not null, primary key (\`user_id\`, \`dept_id\`)) default character set utf8mb4 engine = InnoDB;`);
    this.addSql(`alter table \`rel_user_dept\` add index \`rel_user_dept_user_id_index\` (\`user_id\`);`);
    this.addSql(`alter table \`rel_user_dept\` add index \`rel_user_dept_dept_id_index\` (\`dept_id\`);`);

    this.addSql(`alter table \`rel_role_menu\` add constraint \`rel_role_menu_role_id_foreign\` foreign key (\`role_id\`) references \`sys_role\` (\`id\`) on update cascade on delete cascade;`);
    this.addSql(`alter table \`rel_role_menu\` add constraint \`rel_role_menu_menu_id_foreign\` foreign key (\`menu_id\`) references \`sys_menu\` (\`id\`) on update cascade on delete cascade;`);

    this.addSql(`alter table \`rel_role_dept\` add constraint \`rel_role_dept_role_id_foreign\` foreign key (\`role_id\`) references \`sys_role\` (\`id\`) on update cascade on delete cascade;`);
    this.addSql(`alter table \`rel_role_dept\` add constraint \`rel_role_dept_dept_id_foreign\` foreign key (\`dept_id\`) references \`sys_dept\` (\`id\`) on update cascade on delete cascade;`);

    this.addSql(`alter table \`rel_user_role\` add constraint \`rel_user_role_user_id_foreign\` foreign key (\`user_id\`) references \`sys_user\` (\`id\`) on update cascade on delete cascade;`);
    this.addSql(`alter table \`rel_user_role\` add constraint \`rel_user_role_role_id_foreign\` foreign key (\`role_id\`) references \`sys_role\` (\`id\`) on update cascade on delete cascade;`);

    this.addSql(`alter table \`rel_user_post\` add constraint \`rel_user_post_user_id_foreign\` foreign key (\`user_id\`) references \`sys_user\` (\`id\`) on update cascade on delete cascade;`);
    this.addSql(`alter table \`rel_user_post\` add constraint \`rel_user_post_post_id_foreign\` foreign key (\`post_id\`) references \`sys_post\` (\`id\`) on update cascade on delete cascade;`);

    this.addSql(`alter table \`rel_user_dept\` add constraint \`rel_user_dept_user_id_foreign\` foreign key (\`user_id\`) references \`sys_user\` (\`id\`) on update cascade on delete cascade;`);
    this.addSql(`alter table \`rel_user_dept\` add constraint \`rel_user_dept_dept_id_foreign\` foreign key (\`dept_id\`) references \`sys_dept\` (\`id\`) on update cascade on delete cascade;`);
  }

}
