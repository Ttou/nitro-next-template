-- ============================================================================
-- 审批管理 P0 修复迁移（测试环境）
--
-- 对应 MikroORM 迁移：
--   Migration20261212053129  sys_approval_log.action 增加 SKIP_NODE
--                            sys_approval_task 增加 (instance_id, node_order, approver_id) 唯一索引
--   Migration20261212053130  新增审批改派权限菜单，仅授予 sys.role.admin
--
-- 适用前提：
--   1. 目标库已执行到 Migration20261212150000（其余历史迁移均已应用）
--   2. 使用 MySQL 8.x，连接用户具备 ALTER / INSERT / SELECT 权限
--
-- 特点：
--   - 可重复执行：每一步先做存在性判断
--   - 有重复任务时会在加唯一索引前终止，并给出排查 SQL
--   - 会写入 mikro_orm_migrations，后续 pnpm db:migrate 不会重复执行
--
-- 执行方式：
--   mysql --default-character-set=utf8mb4 -h <host> -P <port> -u <user> -p <db> \
--     < db/scripts/20261212-approval-p0-test.sql
--
-- 执行前建议备份：
--   mysqldump --single-transaction --routines=false -h <host> -u <user> -p <db> \
--     sys_approval_log sys_approval_task sys_menu rel_role_menu mikro_orm_migrations \
--     > approval-p0-backup-$(date +%Y%m%d%H%M%S).sql
-- ============================================================================

SET NAMES utf8mb4;

DROP PROCEDURE IF EXISTS p0_approval_migrate;

DELIMITER $$

CREATE PROCEDURE p0_approval_migrate()
BEGIN
  DECLARE v_count INT DEFAULT 0;

  -- -------------------------------------------------------------------------
  -- 1. 前置校验
  -- -------------------------------------------------------------------------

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
  WHERE name = 'Migration20261212150000';

  IF v_count = 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = '目标库尚未执行到 Migration20261212150000，请先执行 pnpm db:migrate';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM information_schema.tables
  WHERE table_schema = DATABASE()
    AND table_name IN ('sys_approval_log', 'sys_approval_task', 'sys_menu', 'sys_role', 'rel_role_menu');

  IF v_count <> 5 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = '缺少审批或权限相关表，请确认目标库版本与迁移基线一致';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM sys_menu
  WHERE menu_key = 'sys.menu.approval.todo';

  IF v_count = 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = '未找到「待我审批」菜单，无法挂载审批改派按钮';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM sys_role
  WHERE role_key = 'sys.role.admin';

  IF v_count = 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = '未找到 sys.role.admin 角色，无法授予审批改派权限';
  END IF;

  -- -------------------------------------------------------------------------
  -- 2. 唯一索引前置检查：存在重复待办时终止
  --
  -- 排查 SQL：
  --   SELECT instance_id, node_order, approver_id, COUNT(*) AS c
  --   FROM sys_approval_task
  --   GROUP BY instance_id, node_order, approver_id
  --   HAVING c > 1;
  -- -------------------------------------------------------------------------

  SELECT COUNT(*) INTO v_count
  FROM (
    SELECT instance_id, node_order, approver_id
    FROM sys_approval_task
    GROUP BY instance_id, node_order, approver_id
    HAVING COUNT(*) > 1
  ) duplicated_tasks;

  IF v_count > 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'sys_approval_task 存在同一节点重复审批人，请先清理重复任务后再执行';
  END IF;

  -- -------------------------------------------------------------------------
  -- 3. sys_approval_log.action 增加 SKIP_NODE
  -- -------------------------------------------------------------------------

  SELECT COUNT(*) INTO v_count
  FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'sys_approval_log'
    AND column_name = 'action'
    AND column_type LIKE '%SKIP_NODE%';

  IF v_count = 0 THEN
    ALTER TABLE `sys_approval_log`
      MODIFY `action` ENUM(
        'SUBMIT',
        'APPROVE',
        'REJECT',
        'CANCEL',
        'TRANSFER',
        'CC',
        'ADD_SIGNER',
        'SKIP_NODE'
      ) NOT NULL;
  END IF;

  -- -------------------------------------------------------------------------
  -- 4. sys_approval_task 唯一索引
  -- -------------------------------------------------------------------------

  SELECT COUNT(*) INTO v_count
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'sys_approval_task'
    AND index_name = 'sys_approval_task_instance_id_node_order_approver_id_unique';

  IF v_count = 0 THEN
    ALTER TABLE `sys_approval_task`
      ADD UNIQUE `sys_approval_task_instance_id_node_order_approver_id_unique`
        (`instance_id`, `node_order`, `approver_id`);
  END IF;

  -- -------------------------------------------------------------------------
  -- 5. 审批改派权限菜单：仅授予管理员
  -- -------------------------------------------------------------------------

  INSERT INTO `sys_menu` (
    `id`, `created_at`, `updated_at`, `menu_name`, `menu_key`, `menu_type`,
    `order_num`, `parent_id`, `is_available`, `is_delete`
  )
  SELECT
    'c4e8b2a1-6f3d-7b52-8a90-3d1f5e7c9b44',
    NOW(), NOW(),
    '审批改派',
    'sys.menu.approval.task.reassign',
    'F',
    6,
    parent_menu.`id`,
    '1',
    '0'
  FROM `sys_menu` parent_menu
  WHERE parent_menu.`menu_key` = 'sys.menu.approval.todo'
    AND NOT EXISTS (
      SELECT 1
      FROM `sys_menu`
      WHERE `menu_key` = 'sys.menu.approval.task.reassign'
    );

  INSERT IGNORE INTO `rel_role_menu` (`role_id`, `menu_id`)
  SELECT admin_role.`id`, reassign_menu.`id`
  FROM `sys_role` admin_role
  JOIN `sys_menu` reassign_menu
    ON reassign_menu.`menu_key` = 'sys.menu.approval.task.reassign'
  WHERE admin_role.`role_key` = 'sys.role.admin';

  -- -------------------------------------------------------------------------
  -- 6. 变更完成后写入 MikroORM 迁移记录
  -- -------------------------------------------------------------------------

  INSERT INTO `mikro_orm_migrations` (`name`)
  SELECT 'Migration20261212053129'
  WHERE NOT EXISTS (
    SELECT 1 FROM `mikro_orm_migrations`
    WHERE `name` = 'Migration20261212053129'
  );

  INSERT INTO `mikro_orm_migrations` (`name`)
  SELECT 'Migration20261212053130'
  WHERE NOT EXISTS (
    SELECT 1 FROM `mikro_orm_migrations`
    WHERE `name` = 'Migration20261212053130'
  );
END$$

DELIMITER ;

CALL p0_approval_migrate();

DROP PROCEDURE p0_approval_migrate;

-- ============================================================================
-- 结果校验（全部应为 1 / 已登记）
-- ============================================================================

SELECT 'sys_approval_log.action 含 SKIP_NODE' AS check_item,
       IF(COUNT(*) > 0, 'OK', 'FAILED') AS result
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND table_name = 'sys_approval_log'
  AND column_name = 'action'
  AND column_type LIKE '%SKIP_NODE%'
UNION ALL
SELECT 'sys_approval_task 唯一索引',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM information_schema.statistics
WHERE table_schema = DATABASE()
  AND table_name = 'sys_approval_task'
  AND index_name = 'sys_approval_task_instance_id_node_order_approver_id_unique'
UNION ALL
SELECT '审批改派菜单',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM sys_menu
WHERE menu_key = 'sys.menu.approval.task.reassign'
UNION ALL
SELECT '审批改派菜单已授予管理员',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM sys_role admin_role
JOIN rel_role_menu rm ON rm.role_id = admin_role.id
JOIN sys_menu reassign_menu ON reassign_menu.id = rm.menu_id
WHERE admin_role.role_key = 'sys.role.admin'
  AND reassign_menu.menu_key = 'sys.menu.approval.task.reassign'
UNION ALL
SELECT 'Migration20261212053129 已登记',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM mikro_orm_migrations
WHERE name = 'Migration20261212053129'
UNION ALL
SELECT 'Migration20261212053130 已登记',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM mikro_orm_migrations
WHERE name = 'Migration20261212053130';
