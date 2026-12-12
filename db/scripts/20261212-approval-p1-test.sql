-- ============================================================================
-- 审批管理 P1 迁移（测试环境）
--
-- 对应 MikroORM 迁移：
--   Migration20261212160000
--     - sys_approval_template_node.allow_transfer 默认改为 '1'，并回填历史节点
--     - 已软删模板的 template_key 改名，释放原标识给后续新建模板复用
--     - 新增「全部审批」权限按钮，仅授予 sys.role.admin
--
-- 适用前提：
--   1. 已执行 P0 脚本（db/scripts/20261212-approval-p0-test.sql）
--   2. 使用 MySQL 8.x，连接用户具备 ALTER / UPDATE / INSERT / SELECT 权限
--
-- 特点：
--   - 可重复执行：每一步先做存在性判断
--   - 会写入 mikro_orm_migrations，后续 pnpm db:migrate 不会重复执行
--
-- 执行方式：
--   mysql --default-character-set=utf8mb4 -h <host> -P <port> -u <user> -p <db> \
--     < db/scripts/20261212-approval-p1-test.sql
-- ============================================================================

SET NAMES utf8mb4;

DROP PROCEDURE IF EXISTS p1_approval_migrate;

DELIMITER $$

CREATE PROCEDURE p1_approval_migrate()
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
  WHERE name = 'Migration20261212053130';

  IF v_count = 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = '请先执行 P0 迁移（Migration20261212053130），再运行本脚本';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM information_schema.tables
  WHERE table_schema = DATABASE()
    AND table_name IN ('sys_approval_template', 'sys_approval_template_node', 'sys_menu', 'sys_role', 'rel_role_menu');

  IF v_count <> 5 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = '缺少审批或权限相关表，请确认目标库版本与迁移基线一致';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM sys_menu
  WHERE menu_key = 'sys.menu.approval.instance';

  IF v_count = 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = '未找到「我的申请」菜单，无法挂载全部审批按钮';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM sys_role
  WHERE role_key = 'sys.role.admin';

  IF v_count = 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = '未找到 sys.role.admin 角色，无法授予全部审批权限';
  END IF;

  -- -------------------------------------------------------------------------
  -- 2. 转交开关默认放开并回填历史节点
  -- -------------------------------------------------------------------------

  SELECT COUNT(*) INTO v_count
  FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'sys_approval_template_node'
    AND column_name = 'allow_transfer'
    AND column_default = '1';

  IF v_count = 0 THEN
    ALTER TABLE `sys_approval_template_node`
      MODIFY `allow_transfer` ENUM('0', '1') NOT NULL DEFAULT '1';
  END IF;

  UPDATE `sys_approval_template_node`
  SET `allow_transfer` = '1'
  WHERE `allow_transfer` = '0';

  -- -------------------------------------------------------------------------
  -- 3. 历史软删模板释放 templateKey
  -- -------------------------------------------------------------------------

  UPDATE `sys_approval_template`
  SET `template_key` = CONCAT('del:', `id`)
  WHERE `is_delete` = '1'
    AND `template_key` NOT LIKE 'del:%';

  -- -------------------------------------------------------------------------
  -- 4. 全部审批权限菜单：仅授予管理员
  -- -------------------------------------------------------------------------

  INSERT INTO `sys_menu` (
    `id`, `created_at`, `updated_at`, `menu_name`, `menu_key`, `menu_type`,
    `order_num`, `parent_id`, `is_available`, `is_delete`
  )
  SELECT
    'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c55',
    NOW(), NOW(),
    '全部审批',
    'sys.menu.approval.instance.findAll',
    'F',
    6,
    parent_menu.`id`,
    '1',
    '0'
  FROM `sys_menu` parent_menu
  WHERE parent_menu.`menu_key` = 'sys.menu.approval.instance'
    AND NOT EXISTS (
      SELECT 1
      FROM `sys_menu`
      WHERE `menu_key` = 'sys.menu.approval.instance.findAll'
    );

  INSERT IGNORE INTO `rel_role_menu` (`role_id`, `menu_id`)
  SELECT admin_role.`id`, findAll_menu.`id`
  FROM `sys_role` admin_role
  JOIN `sys_menu` findAll_menu
    ON findAll_menu.`menu_key` = 'sys.menu.approval.instance.findAll'
  WHERE admin_role.`role_key` = 'sys.role.admin';

  -- -------------------------------------------------------------------------
  -- 5. 写入 MikroORM 迁移记录
  -- -------------------------------------------------------------------------

  INSERT INTO `mikro_orm_migrations` (`name`)
  SELECT 'Migration20261212160000'
  WHERE NOT EXISTS (
    SELECT 1 FROM `mikro_orm_migrations`
    WHERE `name` = 'Migration20261212160000'
  );
END$$

DELIMITER ;

CALL p1_approval_migrate();

DROP PROCEDURE p1_approval_migrate;

-- ============================================================================
-- 结果校验（全部应为 OK）
-- ============================================================================

SELECT 'allow_transfer 默认放开' AS check_item,
       IF(COUNT(*) > 0, 'OK', 'FAILED') AS result
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND table_name = 'sys_approval_template_node'
  AND column_name = 'allow_transfer'
  AND column_default = '1'
UNION ALL
SELECT '历史节点 allow_transfer 已回填',
       IF(COUNT(*) = 0, 'OK', 'FAILED')
FROM sys_approval_template_node
WHERE allow_transfer = '0'
UNION ALL
SELECT '软删模板已释放 templateKey',
       IF(COUNT(*) = 0, 'OK', 'FAILED')
FROM sys_approval_template
WHERE is_delete = '1'
  AND template_key NOT LIKE 'del:%'
UNION ALL
SELECT '全部审批菜单',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM sys_menu
WHERE menu_key = 'sys.menu.approval.instance.findAll'
UNION ALL
SELECT '全部审批菜单已授予管理员',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM sys_role admin_role
JOIN rel_role_menu rm ON rm.role_id = admin_role.id
JOIN sys_menu findAll_menu ON findAll_menu.id = rm.menu_id
WHERE admin_role.role_key = 'sys.role.admin'
  AND findAll_menu.menu_key = 'sys.menu.approval.instance.findAll'
UNION ALL
SELECT 'Migration20261212160000 已登记',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM mikro_orm_migrations
WHERE name = 'Migration20261212160000';
