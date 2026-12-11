import { Migration } from '@mikro-orm/migrations';

const MENUS: { id: string; key: string; name: string; type: string; parentId?: string; orderNum: number; path?: string; component?: string; redirect?: string; icon?: string }[] = [
  { id: '3c46294e-4921-70d4-9bb6-9b863dbddf06', key: 'sys.menu.approval', name: '审批管理', type: 'M', orderNum: 0, path: '/approval', redirect: '/approval/instance', icon: 'ep:document-checked' },
  { id: 'c2df188f-0576-7922-990b-e58a551a0035', key: 'sys.menu.approval.instance', name: '我的申请', type: 'C', parentId: '3c46294e-4921-70d4-9bb6-9b863dbddf06', orderNum: 1, path: 'instance', component: 'biz/approval/instance' },
  { id: '4052eaff-303d-75f6-9439-57feedf7f18b', key: 'sys.menu.approval.todo', name: '待我审批', type: 'C', parentId: '3c46294e-4921-70d4-9bb6-9b863dbddf06', orderNum: 2, path: 'todo', component: 'biz/approval/todo' },
  { id: '59161d3a-f1f6-735d-96e8-73c5a774850c', key: 'sys.menu.approval.done', name: '我审批的', type: 'C', parentId: '3c46294e-4921-70d4-9bb6-9b863dbddf06', orderNum: 3, path: 'done', component: 'biz/approval/done' },
  { id: '74a91760-4f63-7f18-9945-862e80b3cace', key: 'sys.menu.approval.template', name: '审批模板', type: 'C', parentId: '3c46294e-4921-70d4-9bb6-9b863dbddf06', orderNum: 4, path: 'template', component: 'biz/approval/template' },
  { id: 'ada3c5cf-4d8b-7466-94e7-8e00f48b64f3', key: 'sys.menu.approval.instance.findPage', name: '我的申请分页', type: 'F', parentId: 'c2df188f-0576-7922-990b-e58a551a0035', orderNum: 1 },
  { id: '8d284101-aa08-747d-91ec-370c04f54761', key: 'sys.menu.approval.instance.detail', name: '审批详情', type: 'F', parentId: 'c2df188f-0576-7922-990b-e58a551a0035', orderNum: 2 },
  { id: '7ae22adc-f649-7d2e-94f8-683413d2c9c7', key: 'sys.menu.approval.instance.submit', name: '发起审批', type: 'F', parentId: 'c2df188f-0576-7922-990b-e58a551a0035', orderNum: 3 },
  { id: 'a3cb8994-f05d-7fe3-9a7d-b8af43b3361d', key: 'sys.menu.approval.instance.cancel', name: '撤回审批', type: 'F', parentId: 'c2df188f-0576-7922-990b-e58a551a0035', orderNum: 4 },
  { id: '882e9b16-cb09-76c3-9a44-fbccc2b47f2b', key: 'sys.menu.approval.todo.findPage', name: '待我审批分页', type: 'F', parentId: '4052eaff-303d-75f6-9439-57feedf7f18b', orderNum: 1 },
  { id: '577a3e0b-8eaa-7d5c-9187-ef1d442e6d54', key: 'sys.menu.approval.task.approve', name: '审批同意', type: 'F', parentId: '4052eaff-303d-75f6-9439-57feedf7f18b', orderNum: 2 },
  { id: '6c7c8ad1-99e9-71d8-9ecf-65ed7d62b9d3', key: 'sys.menu.approval.task.reject', name: '审批驳回', type: 'F', parentId: '4052eaff-303d-75f6-9439-57feedf7f18b', orderNum: 3 },
  { id: '3319541c-0e91-712b-9740-644645aa1193', key: 'sys.menu.approval.done.findPage', name: '我审批的分页', type: 'F', parentId: '59161d3a-f1f6-735d-96e8-73c5a774850c', orderNum: 1 },
  { id: '542998e5-21f3-7de5-9835-fb50cc94e8c9', key: 'sys.menu.approval.template.findPage', name: '审批模板分页', type: 'F', parentId: '74a91760-4f63-7f18-9945-862e80b3cace', orderNum: 1 },
  { id: '991b94b5-5f06-7531-93f9-568e4cdbcead', key: 'sys.menu.approval.template.create', name: '审批模板新增', type: 'F', parentId: '74a91760-4f63-7f18-9945-862e80b3cace', orderNum: 2 },
  { id: '14ac7b51-a1bf-7e04-9875-d159cdf43ac5', key: 'sys.menu.approval.template.update', name: '审批模板编辑', type: 'F', parentId: '74a91760-4f63-7f18-9945-862e80b3cace', orderNum: 3 },
  { id: '39b6687d-3876-72a9-9da9-156ff3d4f57b', key: 'sys.menu.approval.template.remove', name: '审批模板删除', type: 'F', parentId: '74a91760-4f63-7f18-9945-862e80b3cace', orderNum: 4 },
];

/**
 * 审批菜单与授权（数据迁移）：已有环境按 menu_key 判重插入，全新环境由 seeder 初始化。
 *
 * 页面菜单先隐藏（is_visible = '0'），前端页面就绪后再改为可见；
 * 管理员授予全部审批菜单，普通用户只授予审批模板之外的（发起与处理）。
 */
export class Migration20261211140000 extends Migration {

  override name = 'Migration20261211140000';

  override up(): void | Promise<void> {
    for (const menu of MENUS) {
      const visible = menu.type === 'C' ? '0' : null;
      const cache = menu.type === 'C' ? '0' : null;
      const columns = [
        '`id`', '`created_at`', '`updated_at`', '`menu_name`', '`menu_key`', '`menu_type`', '`order_num`',
        '`path`', '`component`', '`redirect`', '`icon`', '`parent_id`', '`is_available`', '`is_delete`', '`is_cache`', '`is_frame`', '`is_visible`',
      ].join(', ');
      const values = [
        `'${menu.id}'`, 'NOW()', 'NOW()', `'${menu.name}'`, `'${menu.key}'`, `'${menu.type}'`, String(menu.orderNum),
        menu.path ? `'${menu.path}'` : 'NULL',
        menu.component ? `'${menu.component}'` : 'NULL',
        menu.redirect ? `'${menu.redirect}'` : 'NULL',
        menu.icon ? `'${menu.icon}'` : 'NULL',
        menu.parentId ? `'${menu.parentId}'` : 'NULL',
        `'1'`, `'0'`,
        cache ? `'${cache}'` : 'NULL',
        cache ? `'${cache}'` : 'NULL',
        visible ? `'${visible}'` : 'NULL',
      ].join(', ');

      this.addSql(`insert into \`sys_menu\` (${columns}) select ${values} from dual where not exists (select 1 from \`sys_menu\` where \`menu_key\` = '${menu.key}');`);
    }

    const keys = MENUS.map(menu => `'${menu.key}'`).join(', ');
    const userExcluded = MENUS.filter(menu => menu.key.startsWith('sys.menu.approval.template')).map(menu => `'${menu.key}'`).join(', ');

    this.addSql(`insert ignore into \`rel_role_menu\` (\`role_id\`, \`menu_id\`) select r.\`id\`, m.\`id\` from \`sys_role\` r join \`sys_menu\` m on m.\`menu_key\` in (${keys}) where r.\`role_key\` = 'sys.role.admin';`);
    this.addSql(`insert ignore into \`rel_role_menu\` (\`role_id\`, \`menu_id\`) select r.\`id\`, m.\`id\` from \`sys_role\` r join \`sys_menu\` m on m.\`menu_key\` in (${keys}) and m.\`menu_key\` not in (${userExcluded}) where r.\`role_key\` = 'sys.role.user';`);
  }

  override down(): void | Promise<void> {
    const keys = MENUS.map(menu => `'${menu.key}'`).join(', ');

    this.addSql(`delete rm from \`rel_role_menu\` rm join \`sys_menu\` m on m.\`id\` = rm.\`menu_id\` where m.\`menu_key\` in (${keys});`);
    this.addSql(`delete from \`sys_menu\` where \`menu_key\` in (${keys});`);
  }

}
