-- ============================================================================
-- 审批流程设计器（阶段 A）迁移（测试环境）
--
-- 对应 MikroORM 迁移：
--   Migration20261212200000
--     - sys_approval_template 增加 flow_graph，用于保存 Vue Flow 画布
--
-- 适用前提：已执行 P2 数据归档脚本（Migration20261212190000）
-- 特点：可重复执行；字段先判断存在性；写入 mikro_orm_migrations
--
-- 执行方式：
--   mysql --default-character-set=utf8mb4 -h <host> -P <port> -u <user> -p <db> \
--     < db/scripts/20261212-approval-flow-designer-test.sql
-- ============================================================================

SET NAMES utf8mb4;

DROP PROCEDURE IF EXISTS approval_flow_designer_migrate;

DELIMITER $$

CREATE PROCEDURE approval_flow_designer_migrate()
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
  WHERE name = 'Migration20261212190000';

  IF v_count = 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = '请先执行 P2 数据归档迁移（Migration20261212190000），再运行本脚本';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM information_schema.tables
  WHERE table_schema = DATABASE()
    AND table_name = 'sys_approval_template';

  IF v_count = 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = '缺少审批模板表，请确认目标库版本与迁移基线一致';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'sys_approval_template'
    AND column_name = 'flow_graph';

  IF v_count = 0 THEN
    ALTER TABLE `sys_approval_template`
      ADD COLUMN `flow_graph` JSON NULL AFTER `form_schema`;
  END IF;

  INSERT INTO `mikro_orm_migrations` (`name`)
  SELECT 'Migration20261212200000'
  WHERE NOT EXISTS (
    SELECT 1 FROM `mikro_orm_migrations` WHERE `name` = 'Migration20261212200000'
  );
END$$

DELIMITER ;

CALL approval_flow_designer_migrate();

DROP PROCEDURE approval_flow_designer_migrate;

-- ============================================================================
-- 结果校验（全部应为 OK）
-- ============================================================================

SELECT '模板流程图画布字段' AS check_item,
       IF(COUNT(*) > 0, 'OK', 'FAILED') AS result
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND table_name = 'sys_approval_template'
  AND column_name = 'flow_graph'
UNION ALL
SELECT 'Migration20261212200000 已登记',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM mikro_orm_migrations
WHERE name = 'Migration20261212200000';
