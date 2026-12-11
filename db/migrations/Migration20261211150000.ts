import { Migration } from '@mikro-orm/migrations';

/** 审批菜单的页面组件路径（相对 web/views/biz），与 seeder 保持一致 */
const PAGES: { key: string; component: string }[] = [
  { key: 'sys.menu.approval.instance', component: 'approval/instance' },
  { key: 'sys.menu.approval.todo', component: 'approval/todo' },
  { key: 'sys.menu.approval.done', component: 'approval/done' },
  { key: 'sys.menu.approval.template', component: 'approval/template' },
];

/** 放开侧边栏展示的审批菜单：目录与四个页面 */
const VISIBLE_KEYS = ['sys.menu.approval', ...PAGES.map(page => page.key)];

/**
 * 审批菜单前端就绪：修正页面组件路径（相对 web/views/biz），并把目录与页面菜单改为可见。
 *
 * 此前菜单里写的是 `biz/approval/*`，路由加载时会再拼一层 `views/biz` 导致找不到页面；
 * 菜单本身先隐藏，本次随页面一起放开。
 */
export class Migration20261211150000 extends Migration {

  override name = 'Migration20261211150000';

  override up(): void | Promise<void> {
    for (const page of PAGES) {
      this.addSql(`update \`sys_menu\` set \`component\` = '${page.component}' where \`menu_key\` = '${page.key}';`);
    }

    const visibleKeys = VISIBLE_KEYS.map(key => `'${key}'`).join(', ');
    this.addSql(`update \`sys_menu\` set \`is_visible\` = '1' where \`menu_key\` in (${visibleKeys});`);
  }

  override down(): void | Promise<void> {
    for (const page of PAGES) {
      this.addSql(`update \`sys_menu\` set \`component\` = 'biz/${page.component}' where \`menu_key\` = '${page.key}';`);
    }

    const pageKeys = PAGES.map(page => `'${page.key}'`).join(', ');
    this.addSql(`update \`sys_menu\` set \`is_visible\` = '0' where \`menu_key\` in (${pageKeys});`);
    // 目录菜单在初始数据里没有 is_visible 值，回滚时一并还原为 NULL
    this.addSql(`update \`sys_menu\` set \`is_visible\` = NULL where \`menu_key\` = 'sys.menu.approval';`);
  }

}
