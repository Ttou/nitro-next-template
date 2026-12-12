-- ============================================================================
-- 审批管理 P2 功能与体验迁移（测试环境）
--
-- 对应 MikroORM 迁移：
--   Migration20261212180000
--     - sys_approval_task 增加 transfer_from_id / is_added_signer / added_by_user_id
--     - sys_config 增加审批提醒间隔与提醒次数
--     - sys_menu 增加「审批催办」按钮并授予管理员
--     - sys_dict_type / sys_dict_data 增加审批模板分类 approval_category
--
-- 适用前提：已执行 P2 性能脚本（Migration20261212170000）
-- 特点：可重复执行；字段 / 索引 / 配置 / 菜单 / 字典均先判断存在性；
--       写入 mikro_orm_migrations
--
-- 执行方式：
--   mysql --default-character-set=utf8mb4 -h <host> -P <port> -u <user> -p <db> \
--     < db/scripts/20261212-approval-p2-ux-test.sql
-- ============================================================================

SET NAMES utf8mb4;

DROP PROCEDURE IF EXISTS p2_approval_ux_migrate;

DELIMITER $$

CREATE PROCEDURE p2_approval_ux_migrate()
BEGIN
  DECLARE v_count INT DEFAULT 0;
  DECLARE v_parent_id VARCHAR(36) DEFAULT NULL;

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
  WHERE name = 'Migration20261212170000';

  IF v_count = 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = '请先执行 P2 性能迁移（Migration20261212170000），再运行本脚本';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM information_schema.tables
  WHERE table_schema = DATABASE()
    AND table_name IN ('sys_approval_task', 'sys_config', 'sys_menu', 'sys_dict_type', 'sys_dict_data');

  IF v_count <> 5 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = '缺少审批 / 系统配置 / 菜单 / 字典相关表，请确认目标库版本与迁移基线一致';
  END IF;

  -- 任务审计字段
  SELECT COUNT(*) INTO v_count
  FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'sys_approval_task'
    AND column_name = 'transfer_from_id';

  IF v_count = 0 THEN
    ALTER TABLE `sys_approval_task` ADD COLUMN `transfer_from_id` VARCHAR(255) NULL;
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'sys_approval_task'
    AND column_name = 'is_added_signer';

  IF v_count = 0 THEN
    ALTER TABLE `sys_approval_task`
      ADD COLUMN `is_added_signer` ENUM('YES', 'NO') NOT NULL DEFAULT 'NO';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'sys_approval_task'
    AND column_name = 'added_by_user_id';

  IF v_count = 0 THEN
    ALTER TABLE `sys_approval_task` ADD COLUMN `added_by_user_id` VARCHAR(255) NULL;
  END IF;

  -- 提醒配置：间隔小时数与最大提醒次数
  INSERT INTO `sys_config`
    (`id`, `created_at`, `updated_at`, `config_name`, `config_key`, `config_value`,
     `is_builtin`, `is_available`, `is_delete`, `remark`)
  SELECT 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c60', NOW(), NOW(),
         '审批超时提醒间隔（小时）', 'sys.approval.reminderIntervalHours', '24',
         '1', '1', '0', '审批节点等待超过该小时数后提醒一次'
  WHERE NOT EXISTS (
    SELECT 1 FROM `sys_config` WHERE `config_key` = 'sys.approval.reminderIntervalHours'
  );

  INSERT INTO `sys_config`
    (`id`, `created_at`, `updated_at`, `config_name`, `config_key`, `config_value`,
     `is_builtin`, `is_available`, `is_delete`, `remark`)
  SELECT 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c61', NOW(), NOW(),
         '审批超时提醒次数', 'sys.approval.reminderMaxCount', '3',
         '1', '1', '0', '超过该次数后升级通知管理员，0-不提醒'
  WHERE NOT EXISTS (
    SELECT 1 FROM `sys_config` WHERE `config_key` = 'sys.approval.reminderMaxCount'
  );

  -- 催办按钮：挂在「我的申请」页面下
  SELECT `id` INTO v_parent_id
  FROM `sys_menu`
  WHERE `menu_key` = 'sys.menu.approval.instance'
  LIMIT 1;

  IF v_parent_id IS NOT NULL THEN
    INSERT INTO `sys_menu`
      (`id`, `created_at`, `updated_at`, `menu_name`, `menu_key`, `menu_type`,
       `order_num`, `parent_id`, `is_available`, `is_delete`)
    SELECT 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c56', NOW(), NOW(),
           '审批催办', 'sys.menu.approval.instance.remind', 'F',
           7, v_parent_id, '1', '0'
    WHERE NOT EXISTS (
      SELECT 1 FROM `sys_menu` WHERE `menu_key` = 'sys.menu.approval.instance.remind'
    );

    INSERT IGNORE INTO `rel_role_menu` (`role_id`, `menu_id`)
    SELECT r.`id`, m.`id`
    FROM `sys_role` r
    JOIN `sys_menu` m ON m.`menu_key` = 'sys.menu.approval.instance.remind'
    WHERE r.`role_key` = 'sys.role.admin';
  END IF;

  -- 模板分类字典
  INSERT INTO `sys_dict_type`
    (`id`, `created_at`, `updated_at`, `dict_name`, `dict_type`, `is_available`, `is_delete`)
  SELECT 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c57', NOW(), NOW(),
         '审批模板分类', 'approval_category', '1', '0'
  WHERE NOT EXISTS (
    SELECT 1 FROM `sys_dict_type` WHERE `dict_type` = 'approval_category'
  );

  INSERT INTO `sys_dict_data`
    (`id`, `created_at`, `updated_at`, `dict_label`, `dict_value`, `dict_type`,
     `is_available`, `is_delete`)
  SELECT 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c58', NOW(), NOW(),
         '人事', 'hr', 'approval_category', '1', '0'
  WHERE NOT EXISTS (
    SELECT 1 FROM `sys_dict_data`
    WHERE `dict_type` = 'approval_category' AND `dict_value` = 'hr'
  );

  INSERT INTO `sys_dict_data`
    (`id`, `created_at`, `updated_at`, `dict_label`, `dict_value`, `dict_type`,
     `is_available`, `is_delete`)
  SELECT 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c59', NOW(), NOW(),
         '财务', 'finance', 'approval_category', '1', '0'
  WHERE NOT EXISTS (
    SELECT 1 FROM `sys_dict_data`
    WHERE `dict_type` = 'approval_category' AND `dict_value` = 'finance'
  );

  INSERT INTO `sys_dict_data`
    (`id`, `created_at`, `updated_at`, `dict_label`, `dict_value`, `dict_type`,
     `is_available`, `is_delete`)
  SELECT 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c5a', NOW(), NOW(),
         'IT', 'it', 'approval_category', '1', '0'
  WHERE NOT EXISTS (
    SELECT 1 FROM `sys_dict_data`
    WHERE `dict_type` = 'approval_category' AND `dict_value` = 'it'
  );

  INSERT INTO `sys_dict_data`
    (`id`, `created_at`, `updated_at`, `dict_label`, `dict_value`, `dict_type`,
     `is_available`, `is_delete`)
  SELECT 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c5b', NOW(), NOW(),
         '行政', 'admin', 'approval_category', '1', '0'
  WHERE NOT EXISTS (
    SELECT 1 FROM `sys_dict_data`
    WHERE `dict_type` = 'approval_category' AND `dict_value` = 'admin'
  );

  INSERT INTO `sys_dict_data`
    (`id`, `created_at`, `updated_at`, `dict_label`, `dict_value`, `dict_type`,
     `is_available`, `is_delete`)
  SELECT 'd5f9c3b2-7a4e-7c63-9b01-4e2a6f8d0c5c', NOW(), NOW(),
         '其他', 'other', 'approval_category', '1', '0'
  WHERE NOT EXISTS (
    SELECT 1 FROM `sys_dict_data`
    WHERE `dict_type` = 'approval_category' AND `dict_value` = 'other'
  );

  UPDATE `sys_dict_data`
  SET `is_delete` = '0', `is_available` = '1'
  WHERE `dict_type` = 'approval_category'
    AND `dict_value` IN ('hr', 'finance', 'it', 'admin', 'other');

  INSERT INTO `mikro_orm_migrations` (`name`)
  SELECT 'Migration20261212180000'
  WHERE NOT EXISTS (
    SELECT 1 FROM `mikro_orm_migrations` WHERE `name` = 'Migration20261212180000'
  );
END$$

DELIMITER ;

CALL p2_approval_ux_migrate();

DROP PROCEDURE p2_approval_ux_migrate;

-- ============================================================================
-- 结果校验（全部应为 OK）
-- ============================================================================

SELECT '任务转交来源字段' AS check_item,
       IF(COUNT(*) > 0, 'OK', 'FAILED') AS result
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND table_name = 'sys_approval_task'
  AND column_name = 'transfer_from_id'
UNION ALL
SELECT '任务加签标记字段',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND table_name = 'sys_approval_task'
  AND column_name = 'is_added_signer'
UNION ALL
SELECT '任务加签操作人字段',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND table_name = 'sys_approval_task'
  AND column_name = 'added_by_user_id'
UNION ALL
SELECT '提醒间隔配置',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM `sys_config`
WHERE `config_key` = 'sys.approval.reminderIntervalHours'
UNION ALL
SELECT '提醒次数配置',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM `sys_config`
WHERE `config_key` = 'sys.approval.reminderMaxCount'
UNION ALL
SELECT '催办按钮菜单',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM `sys_menu`
WHERE `menu_key` = 'sys.menu.approval.instance.remind'
UNION ALL
SELECT '催办按钮授予管理员',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM `rel_role_menu` rm
JOIN `sys_role` r ON r.`id` = rm.`role_id` AND r.`role_key` = 'sys.role.admin'
JOIN `sys_menu` m ON m.`id` = rm.`menu_id`
WHERE m.`menu_key` = 'sys.menu.approval.instance.remind'
UNION ALL
SELECT '模板分类字典类型',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM `sys_dict_type`
WHERE `dict_type` = 'approval_category'
UNION ALL
SELECT '模板分类字典项（5 项）',
       IF(COUNT(*) = 5, 'OK', 'FAILED')
FROM `sys_dict_data`
WHERE `dict_type` = 'approval_category'
  AND `dict_value` IN ('hr', 'finance', 'it', 'admin', 'other')
UNION ALL
SELECT 'Migration20261212180000 已登记',
       IF(COUNT(*) > 0, 'OK', 'FAILED')
FROM mikro_orm_migrations
WHERE name = 'Migration20261212180000';
