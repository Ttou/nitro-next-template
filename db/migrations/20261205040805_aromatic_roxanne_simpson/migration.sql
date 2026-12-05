DROP INDEX `sys_config_config_key_unique` ON `sys_config`;--> statement-breakpoint
DROP INDEX `sys_dept_dept_key_unique` ON `sys_dept`;--> statement-breakpoint
DROP INDEX `sys_dict_data_dict_type_dict_value_unique` ON `sys_dict_data`;--> statement-breakpoint
DROP INDEX `sys_dict_type_dict_type_unique` ON `sys_dict_type`;--> statement-breakpoint
DROP INDEX `sys_menu_menu_key_unique` ON `sys_menu`;--> statement-breakpoint
DROP INDEX `sys_post_post_key_unique` ON `sys_post`;--> statement-breakpoint
DROP INDEX `sys_role_role_key_unique` ON `sys_role`;--> statement-breakpoint
DROP INDEX `sys_user_user_name_unique` ON `sys_user`;--> statement-breakpoint
DROP INDEX `sys_user_email_unique` ON `sys_user`;--> statement-breakpoint
ALTER TABLE `sys_dept` MODIFY COLUMN `parent_id` varchar(36);--> statement-breakpoint
ALTER TABLE `sys_menu` MODIFY COLUMN `parent_id` varchar(36);--> statement-breakpoint
ALTER TABLE `sys_notice_read` MODIFY COLUMN `user_id` varchar(36) NOT NULL;--> statement-breakpoint
ALTER TABLE `sys_notice_read` MODIFY COLUMN `notice_id` varchar(36) NOT NULL;--> statement-breakpoint
ALTER TABLE `sys_password_history` MODIFY COLUMN `user_id` varchar(36) NOT NULL;--> statement-breakpoint
ALTER TABLE `sys_storage_file` MODIFY COLUMN `owner_id` varchar(36) NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `sys_config_config_key_is_delete_unique` ON `sys_config` (`config_key`,`is_delete`);--> statement-breakpoint
CREATE UNIQUE INDEX `sys_dept_dept_key_is_delete_unique` ON `sys_dept` (`dept_key`,`is_delete`);--> statement-breakpoint
CREATE UNIQUE INDEX `sys_dict_data_dict_type_dict_value_is_delete_unique` ON `sys_dict_data` (`dict_type`,`dict_value`,`is_delete`);--> statement-breakpoint
CREATE UNIQUE INDEX `sys_dict_type_dict_type_is_delete_unique` ON `sys_dict_type` (`dict_type`,`is_delete`);--> statement-breakpoint
CREATE INDEX `sys_job_is_delete_created_at_index` ON `sys_job` (`is_delete`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `sys_menu_menu_key_is_delete_unique` ON `sys_menu` (`menu_key`,`is_delete`);--> statement-breakpoint
CREATE INDEX `sys_notice_is_delete_status_created_at_index` ON `sys_notice` (`is_delete`,`status`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `sys_post_post_key_is_delete_unique` ON `sys_post` (`post_key`,`is_delete`);--> statement-breakpoint
CREATE UNIQUE INDEX `sys_role_role_key_is_delete_unique` ON `sys_role` (`role_key`,`is_delete`);--> statement-breakpoint
CREATE INDEX `sys_storage_file_created_at_index` ON `sys_storage_file` (`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `sys_user_user_name_is_delete_unique` ON `sys_user` (`user_name`,`is_delete`);--> statement-breakpoint
CREATE UNIQUE INDEX `sys_user_email_is_delete_unique` ON `sys_user` (`email`,`is_delete`);--> statement-breakpoint
ALTER TABLE `sys_dept` ADD CONSTRAINT `sys_dept_parent_id_sys_dept_id_fkey` FOREIGN KEY (`parent_id`) REFERENCES `sys_dept`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE `sys_job_log` ADD CONSTRAINT `sys_job_log_job_id_foreign` FOREIGN KEY (`job_id`) REFERENCES `sys_job`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE `sys_menu` ADD CONSTRAINT `sys_menu_parent_id_sys_menu_id_fkey` FOREIGN KEY (`parent_id`) REFERENCES `sys_menu`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE `sys_notice_read` ADD CONSTRAINT `sys_notice_read_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `sys_user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE `sys_notice_read` ADD CONSTRAINT `sys_notice_read_notice_id_foreign` FOREIGN KEY (`notice_id`) REFERENCES `sys_notice`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE `sys_password_history` ADD CONSTRAINT `sys_password_history_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `sys_user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE `sys_storage_file` ADD CONSTRAINT `sys_storage_file_owner_id_foreign` FOREIGN KEY (`owner_id`) REFERENCES `sys_user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;