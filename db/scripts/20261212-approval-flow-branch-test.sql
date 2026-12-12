-- ============================================================================
-- 审批流程设计器（阶段 B）迁移（测试环境）
--
-- 对应 MikroORM 迁移：
--   Migration20261212210000
--     - sys_approval_instance 增加 current_node_id，按图推进以节点 ID 为准
--     - sys_approval_task 增加 node_id，任务按图节点定位
--     - 两列均可空，旧实例 / 旧任务继续按序号顺延
--
-- 适用前提：已执行阶段 A 脚本（Migration20261212200000）
-- 特点：可重复执行；字段先判断存在性；写入 mikro_orm_migrations
--
-- 执行方式：
--   mysql --default-character-set=utf8mb4 -h <host> -P <port> -u <user> -p <db> \
--     < db/scripts/20261212-approval-flow-branch-test.sql
-- ============================================================================

SET NAMES utf8mb4;

DROP PROCEDURE IF EXISTS approval_flow_branch_migrate;

DELIMITER $$

CREATE PROCEDURE approval_flow_branch_migrate()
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
  WHERE name = 'Migration20261212200000';

  IF v_count = 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = '请先执行阶段 A 脚本（Migration20261212200000），再运行本脚本';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'sys_approval_instance'
    AND column_name = 'current_node_id';

  IF v_count = 0 THEN
    ALTER TABLE `sys_approval_instance`
      ADD COLUMN `current_node_id` VARCHAR(255) NULL AFTER `current_node_order`;
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'sys_approval_task'
    AND column_name = 'node_id';

  IF v_count = 0 THEN
    ALTER TABLE `sys_approval_task`
      ADD COLUMN `node_id` VARCHAR(255) NULL AFTER `node_order`;
  END IF;

  INSERT INTO `mikro_orm_migrations` (`name`)
  SELECT 'Migration20261212210000'
  WHERE NOT EXISTS (
    SELECT 1 FROM `mikro_orm_migrations` WHERE `name` = 'Migration20261212210000'
  );
END$$

DELIMITER ;

CALL approval_flow_branch_migrate();

DROP PROCEDURE approval_flow_branch_migrate;

-- ============================================================================
-- 结果校验（全部应为 OK）
-- ============================================================================

SELECT '实例当前节点 ID 字段' AS check_item,
       IF(COUNT(*) > 0, 'OK', 'FAILED') AS result
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND table_name = 'sys_approval_instance'
  AND column_name = 'current_node_id'
UNION ALL
SELECT '任务节点 ID 字段',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND table_name = 'sys_approval_task'
  AND column_name = 'node_id'
UNION ALL
SELECT 'Migration20261212210000 已登记',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM mikro_orm_migrations
WHERE name = 'Migration20261212210000';
