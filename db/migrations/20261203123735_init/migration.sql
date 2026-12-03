CREATE TABLE `sys_config` (
	`id` varchar(36) PRIMARY KEY,
	`create_by` varchar(255),
	`created_at` datetime NOT NULL,
	`update_by` varchar(255),
	`updated_at` datetime NOT NULL,
	`config_key` varchar(255) NOT NULL,
	`config_name` varchar(255) NOT NULL,
	`config_value` varchar(255) NOT NULL,
	`is_builtin` enum('0','1') NOT NULL,
	`is_available` enum('0','1') NOT NULL,
	`is_delete` enum('0','1') NOT NULL DEFAULT '0',
	`remark` varchar(255),
	CONSTRAINT `sys_config_config_key_unique` UNIQUE INDEX(`config_key`)
);
--> statement-breakpoint
CREATE TABLE `sys_dept` (
	`id` varchar(36) PRIMARY KEY,
	`create_by` varchar(255),
	`created_at` datetime NOT NULL,
	`update_by` varchar(255),
	`updated_at` datetime NOT NULL,
	`parent_id` varchar(255),
	`dept_key` varchar(255) NOT NULL,
	`dept_name` varchar(255) NOT NULL,
	`is_available` enum('0','1') NOT NULL,
	`is_delete` enum('0','1') NOT NULL DEFAULT '0',
	`remark` varchar(255),
	CONSTRAINT `sys_dept_dept_key_unique` UNIQUE INDEX(`dept_key`)
);
--> statement-breakpoint
CREATE TABLE `sys_dict_data` (
	`id` varchar(36) PRIMARY KEY,
	`create_by` varchar(255),
	`created_at` datetime NOT NULL,
	`update_by` varchar(255),
	`updated_at` datetime NOT NULL,
	`dict_label` varchar(255) NOT NULL,
	`dict_value` varchar(255) NOT NULL,
	`dict_type` varchar(255) NOT NULL,
	`is_available` enum('0','1') NOT NULL,
	`is_delete` enum('0','1') NOT NULL DEFAULT '0',
	`remark` varchar(255),
	CONSTRAINT `sys_dict_data_dict_type_dict_value_unique` UNIQUE INDEX(`dict_type`,`dict_value`)
);
--> statement-breakpoint
CREATE TABLE `sys_dict_type` (
	`id` varchar(36) PRIMARY KEY,
	`create_by` varchar(255),
	`created_at` datetime NOT NULL,
	`update_by` varchar(255),
	`updated_at` datetime NOT NULL,
	`dict_name` varchar(255) NOT NULL,
	`dict_type` varchar(255) NOT NULL,
	`is_available` enum('0','1') NOT NULL,
	`is_delete` enum('0','1') NOT NULL DEFAULT '0',
	`remark` varchar(255),
	CONSTRAINT `sys_dict_type_dict_type_unique` UNIQUE INDEX(`dict_type`)
);
--> statement-breakpoint
CREATE TABLE `sys_login_log` (
	`id` varchar(36) PRIMARY KEY,
	`ip` varchar(255) NOT NULL,
	`location` varchar(255) NOT NULL,
	`user_name` varchar(255) NOT NULL,
	`user_agent` text NOT NULL,
	`token` varchar(255),
	`status` int NOT NULL,
	`error_msg` text,
	`operate_time` datetime NOT NULL,
	`cost_time` int NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sys_mail_log` (
	`id` varchar(36) PRIMARY KEY,
	`create_by` varchar(255),
	`created_at` datetime NOT NULL,
	`update_by` varchar(255),
	`updated_at` datetime NOT NULL,
	`mail_type` enum('resetPassword','userCreated','verifyEmail','test') NOT NULL,
	`to_address` text NOT NULL,
	`cc_address` text,
	`bcc_address` text,
	`subject` varchar(255),
	`template` varchar(255) NOT NULL,
	`status` enum('queued','sending','sent','failed') NOT NULL,
	`attempts` int NOT NULL DEFAULT 0,
	`message_id` varchar(255),
	`provider_message_id` varchar(255),
	`error_msg` text,
	`biz_type` varchar(255),
	`biz_id` varchar(255),
	`sent_at` datetime
);
--> statement-breakpoint
CREATE TABLE `sys_oper_log` (
	`id` varchar(36) PRIMARY KEY,
	`title` varchar(255) NOT NULL,
	`business_type` enum('0','1','2','3','4','5','6','7','8','9') NOT NULL,
	`method` varchar(255) NOT NULL,
	`request_method` varchar(255) NOT NULL,
	`oper_name` varchar(255) NOT NULL,
	`oper_url` varchar(255) NOT NULL,
	`oper_ip` varchar(255) NOT NULL,
	`location` varchar(255) NOT NULL,
	`oper_param` text,
	`status` int NOT NULL,
	`error_msg` text,
	`operate_time` datetime NOT NULL,
	`cost_time` int NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sys_menu` (
	`id` varchar(36) PRIMARY KEY,
	`create_by` varchar(255),
	`created_at` datetime NOT NULL,
	`update_by` varchar(255),
	`updated_at` datetime NOT NULL,
	`parent_id` varchar(255),
	`menu_name` varchar(255) NOT NULL,
	`menu_key` varchar(255) NOT NULL,
	`menu_type` enum('C','F','M') NOT NULL,
	`order_num` int NOT NULL,
	`path` varchar(255),
	`component` varchar(255),
	`redirect` varchar(255),
	`icon` varchar(255),
	`is_available` enum('0','1') NOT NULL,
	`is_delete` enum('0','1') NOT NULL DEFAULT '0',
	`is_cache` enum('0','1'),
	`is_frame` enum('0','1'),
	`is_visible` enum('0','1'),
	`remark` varchar(255),
	CONSTRAINT `sys_menu_menu_key_unique` UNIQUE INDEX(`menu_key`)
);
--> statement-breakpoint
CREATE TABLE `sys_notice` (
	`id` varchar(36) PRIMARY KEY,
	`create_by` varchar(255),
	`created_at` datetime NOT NULL,
	`update_by` varchar(255),
	`updated_at` datetime NOT NULL,
	`notice_title` varchar(255) NOT NULL,
	`notice_type` enum('1','2') NOT NULL,
	`notice_content` text NOT NULL,
	`status` enum('0','1') NOT NULL DEFAULT '0',
	`is_delete` enum('0','1') NOT NULL DEFAULT '0',
	`remark` varchar(255)
);
--> statement-breakpoint
CREATE TABLE `sys_notice_read` (
	`id` varchar(36) PRIMARY KEY,
	`create_by` varchar(255),
	`created_at` datetime NOT NULL,
	`update_by` varchar(255),
	`updated_at` datetime NOT NULL,
	`user_id` varchar(255) NOT NULL,
	`notice_id` varchar(255) NOT NULL,
	`read_at` datetime NOT NULL,
	CONSTRAINT `sys_notice_read_user_id_notice_id_unique` UNIQUE INDEX(`user_id`,`notice_id`)
);
--> statement-breakpoint
CREATE TABLE `sys_password_history` (
	`id` varchar(36) PRIMARY KEY,
	`create_by` varchar(255),
	`created_at` datetime NOT NULL,
	`update_by` varchar(255),
	`updated_at` datetime NOT NULL,
	`user_id` varchar(255) NOT NULL,
	`password_hash` varchar(255) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sys_post` (
	`id` varchar(36) PRIMARY KEY,
	`create_by` varchar(255),
	`created_at` datetime NOT NULL,
	`update_by` varchar(255),
	`updated_at` datetime NOT NULL,
	`post_key` varchar(255) NOT NULL,
	`post_name` varchar(255) NOT NULL,
	`is_available` enum('0','1') NOT NULL,
	`is_delete` enum('0','1') NOT NULL DEFAULT '0',
	`remark` varchar(255),
	CONSTRAINT `sys_post_post_key_unique` UNIQUE INDEX(`post_key`)
);
--> statement-breakpoint
CREATE TABLE `rel_role_dept` (
	`role_id` varchar(36) NOT NULL,
	`dept_id` varchar(36) NOT NULL,
	CONSTRAINT PRIMARY KEY(`role_id`,`dept_id`)
);
--> statement-breakpoint
CREATE TABLE `rel_role_menu` (
	`role_id` varchar(36) NOT NULL,
	`menu_id` varchar(36) NOT NULL,
	CONSTRAINT PRIMARY KEY(`role_id`,`menu_id`)
);
--> statement-breakpoint
CREATE TABLE `rel_user_dept` (
	`user_id` varchar(36) NOT NULL,
	`dept_id` varchar(36) NOT NULL,
	CONSTRAINT PRIMARY KEY(`user_id`,`dept_id`)
);
--> statement-breakpoint
CREATE TABLE `rel_user_post` (
	`user_id` varchar(36) NOT NULL,
	`post_id` varchar(36) NOT NULL,
	CONSTRAINT PRIMARY KEY(`user_id`,`post_id`)
);
--> statement-breakpoint
CREATE TABLE `rel_user_role` (
	`user_id` varchar(36) NOT NULL,
	`role_id` varchar(36) NOT NULL,
	CONSTRAINT PRIMARY KEY(`user_id`,`role_id`)
);
--> statement-breakpoint
CREATE TABLE `sys_role` (
	`id` varchar(36) PRIMARY KEY,
	`create_by` varchar(255),
	`created_at` datetime NOT NULL,
	`update_by` varchar(255),
	`updated_at` datetime NOT NULL,
	`role_key` varchar(255) NOT NULL,
	`role_name` varchar(255) NOT NULL,
	`data_scope` enum('all','custom','dept','deptAndChild','self') NOT NULL DEFAULT 'all',
	`is_available` enum('0','1') NOT NULL,
	`is_delete` enum('0','1') NOT NULL DEFAULT '0',
	`remark` varchar(255),
	CONSTRAINT `sys_role_role_key_unique` UNIQUE INDEX(`role_key`)
);
--> statement-breakpoint
CREATE TABLE `sys_storage_file` (
	`id` varchar(36) PRIMARY KEY,
	`create_by` varchar(255),
	`created_at` datetime NOT NULL,
	`update_by` varchar(255),
	`updated_at` datetime NOT NULL,
	`key` varchar(255) NOT NULL,
	`visibility` enum('public','private') NOT NULL,
	`biz` enum('avatars','images','documents','attachments') NOT NULL,
	`original_name` varchar(255) NOT NULL,
	`content_type` varchar(255) NOT NULL,
	`size` int NOT NULL,
	`owner_id` varchar(255) NOT NULL,
	`hash` varchar(64),
	CONSTRAINT `sys_storage_file_key_unique` UNIQUE INDEX(`key`)
);
--> statement-breakpoint
CREATE TABLE `sys_user` (
	`id` varchar(36) PRIMARY KEY,
	`create_by` varchar(255),
	`created_at` datetime NOT NULL,
	`update_by` varchar(255),
	`updated_at` datetime NOT NULL,
	`user_name` varchar(255) NOT NULL,
	`nick_name` varchar(255) NOT NULL,
	`password` varchar(255) NOT NULL,
	`password_updated_at` datetime,
	`email` varchar(255),
	`phone` varchar(255),
	`sex` varchar(255),
	`avatar` varchar(255),
	`is_available` enum('0','1') NOT NULL,
	`is_email_verified` enum('0','1') NOT NULL DEFAULT '1',
	`is_delete` enum('0','1') NOT NULL,
	`remark` varchar(255),
	CONSTRAINT `sys_user_user_name_unique` UNIQUE INDEX(`user_name`),
	CONSTRAINT `sys_user_email_unique` UNIQUE INDEX(`email`)
);
--> statement-breakpoint
CREATE INDEX `sys_mail_log_mail_type_index` ON `sys_mail_log` (`mail_type`);--> statement-breakpoint
CREATE INDEX `sys_mail_log_status_index` ON `sys_mail_log` (`status`);--> statement-breakpoint
CREATE INDEX `sys_notice_read_user_id_index` ON `sys_notice_read` (`user_id`);--> statement-breakpoint
CREATE INDEX `sys_notice_read_notice_id_index` ON `sys_notice_read` (`notice_id`);--> statement-breakpoint
CREATE INDEX `sys_password_history_user_id_created_at_index` ON `sys_password_history` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `rel_role_dept_role_id_index` ON `rel_role_dept` (`role_id`);--> statement-breakpoint
CREATE INDEX `rel_role_dept_dept_id_index` ON `rel_role_dept` (`dept_id`);--> statement-breakpoint
CREATE INDEX `rel_role_menu_role_id_index` ON `rel_role_menu` (`role_id`);--> statement-breakpoint
CREATE INDEX `rel_role_menu_menu_id_index` ON `rel_role_menu` (`menu_id`);--> statement-breakpoint
CREATE INDEX `rel_user_dept_user_id_index` ON `rel_user_dept` (`user_id`);--> statement-breakpoint
CREATE INDEX `rel_user_dept_dept_id_index` ON `rel_user_dept` (`dept_id`);--> statement-breakpoint
CREATE INDEX `rel_user_post_user_id_index` ON `rel_user_post` (`user_id`);--> statement-breakpoint
CREATE INDEX `rel_user_post_post_id_index` ON `rel_user_post` (`post_id`);--> statement-breakpoint
CREATE INDEX `rel_user_role_user_id_index` ON `rel_user_role` (`user_id`);--> statement-breakpoint
CREATE INDEX `rel_user_role_role_id_index` ON `rel_user_role` (`role_id`);--> statement-breakpoint
CREATE INDEX `sys_storage_file_owner_id_index` ON `sys_storage_file` (`owner_id`);--> statement-breakpoint
CREATE INDEX `sys_storage_file_hash_index` ON `sys_storage_file` (`hash`);--> statement-breakpoint
ALTER TABLE `rel_role_dept` ADD CONSTRAINT `rel_role_dept_role_id_foreign` FOREIGN KEY (`role_id`) REFERENCES `sys_role`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE `rel_role_dept` ADD CONSTRAINT `rel_role_dept_dept_id_foreign` FOREIGN KEY (`dept_id`) REFERENCES `sys_dept`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE `rel_role_menu` ADD CONSTRAINT `rel_role_menu_role_id_foreign` FOREIGN KEY (`role_id`) REFERENCES `sys_role`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE `rel_role_menu` ADD CONSTRAINT `rel_role_menu_menu_id_foreign` FOREIGN KEY (`menu_id`) REFERENCES `sys_menu`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE `rel_user_dept` ADD CONSTRAINT `rel_user_dept_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `sys_user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE `rel_user_dept` ADD CONSTRAINT `rel_user_dept_dept_id_foreign` FOREIGN KEY (`dept_id`) REFERENCES `sys_dept`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE `rel_user_post` ADD CONSTRAINT `rel_user_post_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `sys_user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE `rel_user_post` ADD CONSTRAINT `rel_user_post_post_id_foreign` FOREIGN KEY (`post_id`) REFERENCES `sys_post`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE `rel_user_role` ADD CONSTRAINT `rel_user_role_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `sys_user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE `rel_user_role` ADD CONSTRAINT `rel_user_role_role_id_foreign` FOREIGN KEY (`role_id`) REFERENCES `sys_role`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;