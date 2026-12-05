<script setup lang="ts">
/**
 * 系统菜单管理页：以树形表格维护目录/菜单/按钮，支持新增、编辑与删除。
 * 列配置按菜单类型动态隐藏字段：按钮类型不显示路由、组件、跳转、图标、缓存等。
 */
import type { PlusColumn, PlusPageProps } from 'plus-pro-components'
import type { IMenuTypeEnumValue } from '~shared/enums'
import type { ISysMenuEntityExcludeRelationDto } from '~web/apis/globals'
import { Icon } from '@iconify/vue'
import { computed, h, ref, unref } from 'vue'
import { MenuTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { usePageInstance } from '~web/hooks'
import { listToTree, toPayload } from '~web/utils'
import { useCreate, useRemove, useUpdate } from './hooks'

const pageInstance = usePageInstance()
const selectedIds = ref<string[]>([])
const tree = ref<ISysMenuEntityExcludeRelationDto[]>([])

/** 目录与按钮不需要配置缓存、外链 */
const folderOrButtonTypes: IMenuTypeEnumValue[] = [MenuTypeEnum.FOLDER, MenuTypeEnum.BUTTON]

// 新增/编辑共用列配置，menuType 决定表单字段的可见性
const columns = computed<PlusColumn[]>(() => [
  {
    label: '上级菜单',
    prop: 'parentId',
    valueType: 'tree-select',
    fieldProps: {
      data: unref(tree),
      nodeKey: 'id',
      props: {
        label: 'menuName',
        children: 'children',
      },
      checkStrictly: true,
      filterable: true,
    },
    hideInSearch: true,
    hideInTable: true,
  },
  {
    label: '菜单名称',
    prop: 'menuName',
    minWidth: 200,
  },
  {
    label: '菜单标识',
    prop: 'menuKey',
    minWidth: 300,
    fieldProps: {
      disabled: unref(updateVisible),
    },
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '菜单类型',
    prop: 'menuType',
    minWidth: 100,
    valueType: 'select',
    options: MenuTypeEnum.items,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '排序',
    prop: 'orderNum',
    hideInSearch: true,
    valueType: 'input-number',
    fieldProps: {
      min: 1,
    },
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '路由地址',
    prop: 'path',
    minWidth: 150,
    hideInForm: unref(updateVisible)
      ? updateValues.value.menuType === MenuTypeEnum.BUTTON
      : createValues.value.menuType === MenuTypeEnum.BUTTON,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '组件路径',
    prop: 'component',
    minWidth: 150,
    hideInForm: unref(updateVisible)
      ? updateValues.value.menuType === MenuTypeEnum.BUTTON
      : createValues.value.menuType === MenuTypeEnum.BUTTON,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '跳转地址',
    prop: 'redirect',
    minWidth: 150,
    hideInForm: unref(updateVisible)
      ? updateValues.value.menuType === MenuTypeEnum.BUTTON
      : createValues.value.menuType === MenuTypeEnum.BUTTON,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '图标',
    prop: 'icon',
    hideInSearch: true,
    hideInForm: unref(updateVisible)
      ? updateValues.value.menuType === MenuTypeEnum.BUTTON
      : createValues.value.menuType === MenuTypeEnum.BUTTON,
    render(value) {
      return value
        ? h(Icon, { icon: value })
        : null
    },
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '是否可用',
    prop: 'isAvailable',
    minWidth: 100,
    valueType: 'select',
    options: YesOrNoEnum.items,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '是否缓存',
    prop: 'isCache',
    minWidth: 100,
    valueType: 'select',
    options: YesOrNoEnum.items,
    hideInSearch: true,
    hideInForm: unref(updateVisible)
      ? folderOrButtonTypes.includes(updateValues.value.menuType)
      : folderOrButtonTypes.includes(createValues.value.menuType),
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '是否外链',
    prop: 'isFrame',
    minWidth: 100,
    valueType: 'select',
    options: YesOrNoEnum.items,
    hideInSearch: true,
    hideInForm: unref(updateVisible)
      ? folderOrButtonTypes.includes(updateValues.value.menuType)
      : folderOrButtonTypes.includes(createValues.value.menuType),
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '是否可见',
    prop: 'isVisible',
    minWidth: 100,
    valueType: 'select',
    options: YesOrNoEnum.items,
    hideInSearch: true,
    hideInForm: unref(updateVisible)
      ? updateValues.value.menuType === MenuTypeEnum.BUTTON
      : createValues.value.menuType === MenuTypeEnum.BUTTON,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '备注',
    prop: 'remark',
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '创建时间',
    prop: 'createdAt',
    valueType: 'date-picker',
    hideInSearch: true,
    hideInForm: true,
    width: 180,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '更新时间',
    prop: 'updatedAt',
    valueType: 'date-picker',
    hideInSearch: true,
    hideInForm: true,
    width: 180,
    tableColumnProps: {
      align: 'center',
    },
  },
])

const pageProps = computed<PlusPageProps>(() => {
  return {
    columns: unref(columns),
    search: {
      showNumber: 3,
    },
    defaultPageInfo: {
      page: 1,
      pageSize: 20,
    },
    table: {
      adaptive: true,
      actionBar: {
        actionBarTableColumnProps: {
          align: 'center',
        },
        buttons: [
          {
            text: '编辑',
            code: 'update',
            show: hasPermission(PermissionEnum.SYSTEM_MENU_UPDATE),
            props: { type: 'success' },
            onClick({ row }) {
              showUpdate(row)
            },
          },
          {
            text: '删除',
            code: 'delete',
            show: hasPermission(PermissionEnum.SYSTEM_MENU_REMOVE),
            props: (row) => {
              return {
                type: 'warning',
                // sys. 前缀为系统内置菜单，禁止删除
                disabled: row.menuKey.includes('sys.'),
              }
            },
            confirm: {
              message: ({ row }) => `确定删除【${row.dictLabel}】吗？`,
              options: {
                type: 'warning',
              },
            },
            onConfirm({ row }) {
              confirmRemove([row.id])
            },
          },
        ],
      },
      onSelectionChange: (data: any[]) => {
        selectedIds.value = Array.from(data, item => item.id)
      },
    },
    request: async ({ ...rest }) => {
      const list = await Apis.SystemMenu.findList({
        data: toPayload(rest),
      })
      const data = listToTree(list)

      // 菜单以树形一次性返回，无分页
      return { data, total: data.length }
    },
    pagination: false,
    searchCardProps: {
      shadow: 'never',
    },
    tableCardProps: {
      shadow: 'never',
    },
  }
})

/** 刷新上级菜单下拉树，增删改打开抽屉前调用 */
async function getTree() {
  const list = await Apis.SystemMenu.findList({ data: {} })
  tree.value = listToTree(list)
}

const { createVisible, createValues, createDrawerProps, showCreate, confirmCreate } = useCreate({ pageInstance, columns, getTree })
const { updateVisible, updateValues, updateDrawerProps, showUpdate, confirmUpdate } = useUpdate({ pageInstance, columns, getTree })
const { confirmRemove } = useRemove({ pageInstance, selectedIds })
</script>

<template>
  <div class="auto-page">
    <plus-page ref="pageInstance" v-bind="pageProps">
      <template #table-title>
        <el-space>
          <el-button v-permission="PermissionEnum.SYSTEM_MENU_CREATE" type="primary" @click="showCreate">
            <template #icon>
              <Icon icon="ep:plus" />
            </template>
            {{ '添加' }}
          </el-button>
        </el-space>
      </template>
    </plus-page>
    <!-- 新增 -->
    <plus-drawer-form
      v-model:visible="createVisible"
      v-model="createValues"
      v-bind="createDrawerProps"
      @confirm="confirmCreate"
    />
    <!-- 更新 -->
    <plus-drawer-form
      v-model:visible="updateVisible"
      v-model="updateValues"
      v-bind="updateDrawerProps"
      @confirm="confirmUpdate"
    />
  </div>
</template>
