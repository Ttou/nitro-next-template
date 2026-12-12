-- ============================================================================
-- 审批管理 P2 数据归档清理迁移（测试环境）
--
-- 对应 MikroORM 迁移：
--   Migration20261212190000
--     - sys_approval_instance 增加 (status, updated_at) 索引
--     - sys_config 增加审批数据保留天数 sys.approval.archiveRetentionDays
--
-- 适用前提：已执行 P2 功能与体验脚本（Migration20261212180000）
-- 特点：可重复执行；索引 / 配置先判断存在性；写入 mikro_orm_migrations
--
-- 执行方式：
--   mysql --default-character-set=utf8mb4 -h <host> -P <port> -u <user> -p <db> \
--     < db/scripts/20261212-approval-p2-archive-test.sql
-- ============================================================================

SET NAMES utf8mb4;

DROP PROCEDURE IF EXISTS p2_approval_archive_migrate;

DELIMITER $$

CREATE PROCEDURE p2_approval_archive_migrate()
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
  WHERE name = 'Migration20261212180000';

  IF v_count = 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = '请先执行 P2 功能与体验迁移（Migration20261212180000），再运行本脚本';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM information_schema.tables
  WHERE table_schema = DATABASE()
    AND table_name IN ('sys_approval_instance', 'sys_config');

  IF v_count <> 2 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = '缺少审批实例或系统配置表，请确认目标库版本与迁移基线一致';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'sys_approval_instance'
    AND index_name = 'sys_approval_instance_status_updated_at_index';

  IF v_count = 0 THEN
    ALTER TABLE `sys_approval_instance`
      ADD INDEX `sys_approval_instance_status_updated_at_index` (`status`, `updated_at`);
  END IF;

  INSERT INTO `sys_config`
    (`id`, `created_at`, `updated_at`, `config_name`, `config_key`, `config_value`,
     `is_builtin`, `is_available`, `is_delete`, `remark`)
  SELECT 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c62', NOW(), NOW(),
         '审批数据保留天数', 'sys.approval.archiveRetentionDays', '0',
         '1', '1', '0', '已结束审批数据的保留天数，超期后每天自动清理，0-不清理'
  WHERE NOT EXISTS (
    SELECT 1 FROM `sys_config` WHERE `config_key` = 'sys.approval.archiveRetentionDays'
  );

  INSERT INTO `mikro_orm_migrations` (`name`)
  SELECT 'Migration20261212190000'
  WHERE NOT EXISTS (
    SELECT 1 FROM `mikro_orm_migrations` WHERE `name` = 'Migration20261212190000'
  );
END$$

DELIMITER ;

CALL p2_approval_archive_migrate();

DROP PROCEDURE p2_approval_archive_migrate;

-- ============================================================================
-- 结果校验（全部应为 OK）
-- ============================================================================

SELECT '实例状态更新时间索引' AS check_item,
       IF(COUNT(*) > 0, 'OK', 'FAILED') AS result
FROM information_schema.statistics
WHERE table_schema = DATABASE()
  AND table_name = 'sys_approval_instance'
  AND index_name = 'sys_approval_instance_status_updated_at_index'
UNION ALL
SELECT '审批数据保留天数配置',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM `sys_config`
WHERE `config_key` = 'sys.approval.archiveRetentionDays'
UNION ALL
SELECT 'Migration20261212190000 已登记',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM mikro_orm_migrations
WHERE name = 'Migration20261212190000';
