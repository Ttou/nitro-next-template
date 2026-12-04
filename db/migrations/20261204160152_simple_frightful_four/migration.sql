CREATE TABLE `sys_job` (
	`id` varchar(36) PRIMARY KEY,
	`create_by` varchar(255),
	`created_at` datetime NOT NULL,
	`update_by` varchar(255),
	`updated_at` datetime NOT NULL,
	`job_name` varchar(255) NOT NULL,
	`job_key` varchar(255) NOT NULL,
	`cron_expression` varchar(255) NOT NULL,
	`is_available` enum('0','1') NOT NULL,
	`is_delete` enum('0','1') NOT NULL DEFAULT '0',
	`remark` varchar(255),
	CONSTRAINT `sys_job_job_key_unique` UNIQUE INDEX(`job_key`)
);
--> statement-breakpoint
CREATE TABLE `sys_job_log` (
	`id` varchar(36) PRIMARY KEY,
	`job_id` varchar(36) NOT NULL,
	`job_name` varchar(255) NOT NULL,
	`job_key` varchar(255) NOT NULL,
	`trigger_type` enum('auto','manual') NOT NULL,
	`status` enum('success','fail') NOT NULL,
	`message` text,
	`error_msg` text,
	`trigger_by` varchar(255),
	`started_at` datetime NOT NULL,
	`ended_at` datetime,
	`cost_time` int NOT NULL
);
--> statement-breakpoint
CREATE INDEX `sys_job_log_job_id_index` ON `sys_job_log` (`job_id`);--> statement-breakpoint
CREATE INDEX `sys_job_log_started_at_index` ON `sys_job_log` (`started_at`);