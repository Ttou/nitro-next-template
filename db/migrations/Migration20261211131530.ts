import { Migration } from '@mikro-orm/migrations';

/**
 * 对账迁移：把历史库的表结构对齐到当前实体定义。
 *
 * 早先的库由另一套数据层生成，存在复合唯一索引（`xxx + is_delete`）、自引用外键、
 * 以及多余的 `created_at` / `operate_time` 索引；实体已改成单列唯一 + 普通索引，这里一次性对齐。
 *
 * 注意：`nest_workflows_*` 与 `__drizzle_migrations` 不在 MikroORM 的实体范围里，
 * 生成器会把它们当成「多余的表」并生成 drop，这里已显式剔除——工作流表由
 * `@nestjs/workflows` 的 store 自行迁移，删掉会丢数据。
 */
export class Migration20261211131530 extends Migration {

  override name = 'Migration20261211131530';

  override up(): void | Promise<void> {
    this.addSql(`alter table \`sys_dept\` drop foreign key \`sys_dept_parent_id_sys_dept_id_fkey\`;`);

    this.addSql(`alter table \`sys_job_log\` drop foreign key \`sys_job_log_job_id_foreign\`;`);

    this.addSql(`alter table \`sys_menu\` drop foreign key \`sys_menu_parent_id_sys_menu_id_fkey\`;`);

    this.addSql(`alter table \`sys_notice_read\` drop foreign key \`sys_notice_read_notice_id_foreign\`;`);
    this.addSql(`alter table \`sys_notice_read\` drop foreign key \`sys_notice_read_user_id_foreign\`;`);

    this.addSql(`alter table \`sys_password_history\` drop foreign key \`sys_password_history_user_id_foreign\`;`);

    this.addSql(`alter table \`sys_storage_file\` drop foreign key \`sys_storage_file_owner_id_foreign\`;`);

    this.addSql(`alter table \`sys_config\` drop index \`sys_config_config_key_is_delete_unique\`;`);
    this.addSql(`alter table \`sys_config\` add unique \`sys_config_config_key_unique\` (\`config_key\`);`);

    this.addSql(`alter table \`sys_dept\` drop index \`sys_dept_dept_key_is_delete_unique\`;`);
    this.addSql(`alter table \`sys_dept\` drop index \`sys_dept_parent_id_sys_dept_id_fkey\`;`);
    this.addSql(`alter table \`sys_dept\` modify \`parent_id\` varchar(255) null;`);
    this.addSql(`alter table \`sys_dept\` add unique \`sys_dept_dept_key_unique\` (\`dept_key\`);`);

    this.addSql(`alter table \`sys_dict_data\` drop index \`sys_dict_data_dict_type_dict_value_is_delete_unique\`;`);
    this.addSql(`alter table \`sys_dict_data\` add unique \`sys_dict_data_dict_type_dict_value_unique\` (\`dict_type\`, \`dict_value\`);`);

    this.addSql(`alter table \`sys_dict_type\` drop index \`sys_dict_type_dict_type_is_delete_unique\`;`);
    this.addSql(`alter table \`sys_dict_type\` add unique \`sys_dict_type_dict_type_unique\` (\`dict_type\`);`);

    this.addSql(`alter table \`sys_job\` drop index \`sys_job_is_delete_created_at_index\`;`);
    this.addSql(`alter table \`sys_job\` add index \`sys_job_is_delete_index\` (\`is_delete\`);`);

    this.addSql(`alter table \`sys_job_log\` modify \`job_id\` varchar(255) not null;`);

    this.addSql(`alter table \`sys_login_log\` drop index \`sys_login_log_operate_time_index\`;`);

    this.addSql(`alter table \`sys_mail_log\` drop index \`sys_mail_log_created_at_index\`;`);

    this.addSql(`alter table \`sys_menu\` drop index \`sys_menu_menu_key_is_delete_unique\`;`);
    this.addSql(`alter table \`sys_menu\` drop index \`sys_menu_parent_id_sys_menu_id_fkey\`;`);
    this.addSql(`alter table \`sys_menu\` modify \`parent_id\` varchar(255) null;`);
    this.addSql(`alter table \`sys_menu\` add unique \`sys_menu_menu_key_unique\` (\`menu_key\`);`);

    this.addSql(`alter table \`sys_notice\` drop index \`sys_notice_is_delete_status_created_at_index\`;`);

    this.addSql(`alter table \`sys_notice_read\` modify \`notice_id\` varchar(255) not null;`);
    this.addSql(`alter table \`sys_notice_read\` modify \`user_id\` varchar(255) not null;`);

    this.addSql(`alter table \`sys_oper_log\` drop index \`sys_oper_log_operate_time_index\`;`);

    this.addSql(`alter table \`sys_password_history\` modify \`user_id\` varchar(255) not null;`);

    this.addSql(`alter table \`sys_post\` drop index \`sys_post_post_key_is_delete_unique\`;`);
    this.addSql(`alter table \`sys_post\` add unique \`sys_post_post_key_unique\` (\`post_key\`);`);

    this.addSql(`alter table \`sys_role\` drop index \`sys_role_role_key_is_delete_unique\`;`);
    this.addSql(`alter table \`sys_role\` add unique \`sys_role_role_key_unique\` (\`role_key\`);`);

    this.addSql(`alter table \`sys_storage_file\` drop index \`sys_storage_file_created_at_index\`;`);
    this.addSql(`alter table \`sys_storage_file\` modify \`owner_id\` varchar(255) not null;`);

    this.addSql(`alter table \`sys_user\` drop index \`sys_user_email_is_delete_unique\`;`);
    this.addSql(`alter table \`sys_user\` drop index \`sys_user_user_name_is_delete_unique\`;`);
    this.addSql(`alter table \`sys_user\` add unique \`sys_user_user_name_unique\` (\`user_name\`);`);
    this.addSql(`alter table \`sys_user\` add unique \`sys_user_email_unique\` (\`email\`);`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table \`sys_config\` drop index \`sys_config_config_key_unique\`;`);
    this.addSql(`alter table \`sys_config\` add unique \`sys_config_config_key_is_delete_unique\` (\`config_key\`, \`is_delete\`);`);

    this.addSql(`alter table \`sys_dept\` drop index \`sys_dept_dept_key_unique\`;`);
    this.addSql(`alter table \`sys_dept\` modify \`parent_id\` varchar(36) null;`);
    this.addSql(`alter table \`sys_dept\` add constraint \`sys_dept_parent_id_sys_dept_id_fkey\` foreign key (\`parent_id\`) references \`sys_dept\` (\`id\`) on update cascade on delete restrict;`);
    this.addSql(`alter table \`sys_dept\` add unique \`sys_dept_dept_key_is_delete_unique\` (\`dept_key\`, \`is_delete\`);`);
    this.addSql(`alter table \`sys_dept\` add index \`sys_dept_parent_id_sys_dept_id_fkey\` (\`parent_id\`);`);

    this.addSql(`alter table \`sys_dict_data\` drop index \`sys_dict_data_dict_type_dict_value_unique\`;`);
    this.addSql(`alter table \`sys_dict_data\` add unique \`sys_dict_data_dict_type_dict_value_is_delete_unique\` (\`dict_type\`, \`dict_value\`, \`is_delete\`);`);

    this.addSql(`alter table \`sys_dict_type\` drop index \`sys_dict_type_dict_type_unique\`;`);
    this.addSql(`alter table \`sys_dict_type\` add unique \`sys_dict_type_dict_type_is_delete_unique\` (\`dict_type\`, \`is_delete\`);`);

    this.addSql(`alter table \`sys_job\` drop index \`sys_job_is_delete_index\`;`);
    this.addSql(`alter table \`sys_job\` add index \`sys_job_is_delete_created_at_index\` (\`is_delete\`, \`created_at\`);`);

    this.addSql(`alter table \`sys_job_log\` modify \`job_id\` varchar(36) not null;`);
    this.addSql(`alter table \`sys_job_log\` add constraint \`sys_job_log_job_id_foreign\` foreign key (\`job_id\`) references \`sys_job\` (\`id\`) on update cascade on delete cascade;`);

    this.addSql(`alter table \`sys_login_log\` add index \`sys_login_log_operate_time_index\` (\`operate_time\`);`);

    this.addSql(`alter table \`sys_mail_log\` add index \`sys_mail_log_created_at_index\` (\`created_at\`);`);

    this.addSql(`alter table \`sys_menu\` drop index \`sys_menu_menu_key_unique\`;`);
    this.addSql(`alter table \`sys_menu\` modify \`parent_id\` varchar(36) null;`);
    this.addSql(`alter table \`sys_menu\` add constraint \`sys_menu_parent_id_sys_menu_id_fkey\` foreign key (\`parent_id\`) references \`sys_menu\` (\`id\`) on update cascade on delete restrict;`);
    this.addSql(`alter table \`sys_menu\` add unique \`sys_menu_menu_key_is_delete_unique\` (\`menu_key\`, \`is_delete\`);`);
    this.addSql(`alter table \`sys_menu\` add index \`sys_menu_parent_id_sys_menu_id_fkey\` (\`parent_id\`);`);

    this.addSql(`alter table \`sys_notice\` add index \`sys_notice_is_delete_status_created_at_index\` (\`is_delete\`, \`status\`, \`created_at\`);`);

    this.addSql(`alter table \`sys_notice_read\` modify \`user_id\` varchar(36) not null;`);
    this.addSql(`alter table \`sys_notice_read\` modify \`notice_id\` varchar(36) not null;`);
    this.addSql(`alter table \`sys_notice_read\` add constraint \`sys_notice_read_notice_id_foreign\` foreign key (\`notice_id\`) references \`sys_notice\` (\`id\`) on update cascade on delete cascade;`);
    this.addSql(`alter table \`sys_notice_read\` add constraint \`sys_notice_read_user_id_foreign\` foreign key (\`user_id\`) references \`sys_user\` (\`id\`) on update cascade on delete cascade;`);

    this.addSql(`alter table \`sys_oper_log\` add index \`sys_oper_log_operate_time_index\` (\`operate_time\`);`);

    this.addSql(`alter table \`sys_password_history\` modify \`user_id\` varchar(36) not null;`);
    this.addSql(`alter table \`sys_password_history\` add constraint \`sys_password_history_user_id_foreign\` foreign key (\`user_id\`) references \`sys_user\` (\`id\`) on update cascade on delete cascade;`);

    this.addSql(`alter table \`sys_post\` drop index \`sys_post_post_key_unique\`;`);
    this.addSql(`alter table \`sys_post\` add unique \`sys_post_post_key_is_delete_unique\` (\`post_key\`, \`is_delete\`);`);

    this.addSql(`alter table \`sys_role\` drop index \`sys_role_role_key_unique\`;`);
    this.addSql(`alter table \`sys_role\` add unique \`sys_role_role_key_is_delete_unique\` (\`role_key\`, \`is_delete\`);`);

    this.addSql(`alter table \`sys_storage_file\` modify \`owner_id\` varchar(36) not null;`);
    this.addSql(`alter table \`sys_storage_file\` add constraint \`sys_storage_file_owner_id_foreign\` foreign key (\`owner_id\`) references \`sys_user\` (\`id\`) on update cascade on delete cascade;`);
    this.addSql(`alter table \`sys_storage_file\` add index \`sys_storage_file_created_at_index\` (\`created_at\`);`);

    this.addSql(`alter table \`sys_user\` drop index \`sys_user_user_name_unique\`;`);
    this.addSql(`alter table \`sys_user\` drop index \`sys_user_email_unique\`;`);
    this.addSql(`alter table \`sys_user\` add unique \`sys_user_email_is_delete_unique\` (\`email\`, \`is_delete\`);`);
    this.addSql(`alter table \`sys_user\` add unique \`sys_user_user_name_is_delete_unique\` (\`user_name\`, \`is_delete\`);`);
  }

}
