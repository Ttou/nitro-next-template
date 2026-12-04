DROP INDEX `sys_job_job_key_unique` ON `sys_job`;--> statement-breakpoint
CREATE INDEX `sys_job_job_key_index` ON `sys_job` (`job_key`);