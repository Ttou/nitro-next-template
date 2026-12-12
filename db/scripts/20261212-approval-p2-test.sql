-- ============================================================================
-- 审批管理 P2 迁移（测试环境）
--
-- 对应 MikroORM 迁移：
--   Migration20261212170000
--     - sys_approval_instance (applicant_id, created_at)
--     - sys_approval_instance (status, submitted_at)
--     - sys_approval_task (approver_id, status, created_at)
--     - sys_approval_log (task_id)
--     - sys_approval_cc (instance_id, user_id)
--
-- 适用前提：已执行 P1 脚本（Migration20261212160000）
-- 特点：可重复执行；所有索引先判断存在性；写入 mikro_orm_migrations
--
-- 执行方式：
--   mysql --default-character-set=utf8mb4 -h <host> -P <port> -u <user> -p <db> \
--     < db/scripts/20261212-approval-p2-test.sql
-- ============================================================================

SET NAMES utf8mb4;

DROP PROCEDURE IF EXISTS p2_approval_migrate;

DELIMITER $$

CREATE PROCEDURE p2_approval_migrate()
BEGIN
  DECLARE v_count INT DEFAULT 0;

  SELECT COUNT(*) INTO v_count
  FROM information_schema.tables
  WHERE table_schema = DATABASE()
    AND table_name = 'mikro_orm_migrations';

  IF v_count = 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = '未找到 mikro_orm_migrations，请确认连接的是正确的业务库';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM mikro_orm_migrations
  WHERE name = 'Migration20261212160000';

  IF v_count = 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = '请先执行 P1 迁移（Migration20261212160000），再运行本脚本';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM information_schema.tables
  WHERE table_schema = DATABASE()
    AND table_name IN ('sys_approval_instance', 'sys_approval_task', 'sys_approval_log', 'sys_approval_cc');

  IF v_count <> 4 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = '缺少审批相关表，请确认目标库版本与迁移基线一致';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'sys_approval_instance'
    AND index_name = 'sys_approval_instance_applicant_id_created_at_index';

  IF v_count = 0 THEN
    ALTER TABLE `sys_approval_instance`
      ADD INDEX `sys_approval_instance_applicant_id_created_at_index` (`applicant_id`, `created_at`);
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'sys_approval_instance'
    AND index_name = 'sys_approval_instance_status_submitted_at_index';

  IF v_count = 0 THEN
    ALTER TABLE `sys_approval_instance`
      ADD INDEX `sys_approval_instance_status_submitted_at_index` (`status`, `submitted_at`);
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'sys_approval_task'
    AND index_name = 'sys_approval_task_approver_id_status_created_at_index';

  IF v_count = 0 THEN
    ALTER TABLE `sys_approval_task`
      ADD INDEX `sys_approval_task_approver_id_status_created_at_index` (`approver_id`, `status`, `created_at`);
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'sys_approval_log'
    AND index_name = 'sys_approval_log_task_id_index';

  IF v_count = 0 THEN
    ALTER TABLE `sys_approval_log`
      ADD INDEX `sys_approval_log_task_id_index` (`task_id`);
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'sys_approval_cc'
    AND index_name = 'sys_approval_cc_instance_id_user_id_index';

  IF v_count = 0 THEN
    ALTER TABLE `sys_approval_cc`
      ADD INDEX `sys_approval_cc_instance_id_user_id_index` (`instance_id`, `user_id`);
  END IF;

  INSERT INTO `mikro_orm_migrations` (`name`)
  SELECT 'Migration20261212170000'
  WHERE NOT EXISTS (
    SELECT 1 FROM `mikro_orm_migrations`
    WHERE `name` = 'Migration20261212170000'
  );
END$$

DELIMITER ;

CALL p2_approval_migrate();

DROP PROCEDURE p2_approval_migrate;

-- ============================================================================
-- 结果校验（全部应为 OK）
-- ============================================================================

SELECT '实例申请人时间索引' AS check_item,
       IF(COUNT(*) > 0, 'OK', 'FAILED') AS result
FROM information_schema.statistics
WHERE table_schema = DATABASE()
  AND table_name = 'sys_approval_instance'
  AND index_name = 'sys_approval_instance_applicant_id_created_at_index'
UNION ALL
SELECT '实例状态提交时间索引',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM information_schema.statistics
WHERE table_schema = DATABASE()
  AND table_name = 'sys_approval_instance'
  AND index_name = 'sys_approval_instance_status_submitted_at_index'
UNION ALL
SELECT '任务审批人状态时间索引',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM information_schema.statistics
WHERE table_schema = DATABASE()
  AND table_name = 'sys_approval_task'
  AND index_name = 'sys_approval_task_approver_id_status_created_at_index'
UNION ALL
SELECT '日志任务索引',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM information_schema.statistics
WHERE table_schema = DATABASE()
  AND table_name = 'sys_approval_log'
  AND index_name = 'sys_approval_log_task_id_index'
UNION ALL
SELECT '抄送实例用户索引',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM information_schema.statistics
WHERE table_schema = DATABASE()
  AND table_name = 'sys_approval_cc'
  AND index_name = 'sys_approval_cc_instance_id_user_id_index'
UNION ALL
SELECT 'Migration20261212170000 已登记',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM mikro_orm_migrations
WHERE name = 'Migration20261212170000';
