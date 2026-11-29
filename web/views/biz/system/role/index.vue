<script setup lang="ts">
import type { PlusColumn, PlusPageProps } from 'plus-pro-components'
import { Icon } from '@iconify/vue'
import { ElLink } from 'element-plus'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, h, onMounted, ref, unref } from 'vue'
import { useRouter } from 'vue-router'
import { DataScopeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { usePageInstance } from '~web/hooks'
import { listToTree, toPayload } from '~web/utils'
import { useAssignMenu, useCreate, useExport, useRemove, useUpdate } from './hooks'

const pageInstance = usePageInstance()
const selectedIds = ref<string[]>([])

const router = useRouter()

const deptTreeOptions = ref<any[]>([])

function mapDeptOptions(nodes: any[]): any[] {
  return nodes.map(node => ({
    value: node.id,
    label: node.deptName,
    children: node.children ? mapDeptOptions(node.children) : undefined,
  }))
}

onMounted(async () => {
  const deptList = await Apis.SystemDept.findList({ data: {} })

  deptTreeOptions.value = mapDeptOptions(listToTree(deptList))
})

const customScopeEditing = computed(() =>
  unref(createValues)?.dataScope === DataScopeEnum.CUSTOM
  || unref(updateValues)?.dataScope === DataScopeEnum.CUSTOM,
)

const columns = computed<PlusColumn[]>(() => [
  {
    label: '角色名称',
    prop: 'roleName',
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '角色标识',
    prop: 'roleKey',
    fieldProps: {
      disabled: unref(updateVisible),
    },
    render(value, data) {
      return h(
        ElLink,
        {
          type: 'primary',
          onClick: () => router.push({
            path: '/system/role/auth',
            query: { id: data.row.id },
          }),
        },
        () => value,
      )
    },
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '数据范围',
    prop: 'dataScope',
    valueType: 'select',
    options: DataScopeEnum.items,
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '部门',
    prop: 'deptIds',
    valueType: 'tree-select',
    hideInSearch: true,
    hideInTable: true,
    hideInForm: !customScopeEditing.value,
    fieldProps: {
      data: deptTreeOptions.value,
      multiple: true,
      checkStrictly: true,
      clearable: true,
      filterable: true,
    },
  },
  {
    label: '是否可用',
    prop: 'isAvailable',
    valueType: 'select',
    options: YesOrNoEnum.items,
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
    fieldProps: {
      type: 'datetimerange',
    },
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
      hasIndexColumn: true,
      isSelection: true,
      indexTableColumnProps: {
        label: '序号',
      },
      actionBar: {
        actionBarTableColumnProps: {
          align: 'center',
        },
        buttons: [
          {
            text: '分配菜单',
            code: 'assignMenu',
            show: hasPermission(PermissionEnum.SYSTEM_ROLE_MENU_ASSIGN),
            props: { type: 'primary' },
            onClick({ row }) {
              showAssignMenu(row)
            },
          },
          {
            text: '编辑',
            code: 'update',
            show: hasPermission(PermissionEnum.SYSTEM_ROLE_UPDATE),
            props: { type: 'success' },
            onClick({ row }) {
              showUpdate(row)
            },
          },
          {
            text: '删除',
            code: 'delete',
            show: hasPermission(PermissionEnum.SYSTEM_ROLE_REMOVE),
            props: row => ({
              type: 'warning',
              disabled: row.roleKey.includes('sys.'),
            }),
            confirm: {
              message: ({ row }) => `确定删除【${row.roleName}】吗？`,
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
    request: async (params) => {
      const _params = cloneDeep(params)

      if (_params.createdAt) {
        Reflect.set(_params, 'beginTime', _params.createdAt[0])
        Reflect.set(_params, 'endTime', _params.createdAt[1])
      }

      Reflect.deleteProperty(_params, 'createdAt')

      return await Apis.SystemRole.findPage({
        data: toPayload(_params),
      })
    },
    searchCardProps: {
      shadow: 'never',
    },
    tableCardProps: {
      shadow: 'never',
    },
  }
})

const { createVisible, createValues, createDialogProps, createFormProps, showCreate, confirmCreate } = useCreate({ pageInstance, columns })
const { updateVisible, updateValues, updateDialogProps, updateFormProps, showUpdate, confirmUpdate } = useUpdate({ pageInstance, columns })
const { confirmRemove } = useRemove({ pageInstance, selectedIds })
const { confirmExport } = useExport({ pageInstance })
const { assignMenuVisible, assignMenuValues, assignMenuDialogProps, assignMenuFormProps, showAssignMenu, confirmAssignMenu } = useAssignMenu({ pageInstance })
</script>

<template>
  <div class="auto-page">
    <plus-page ref="pageInstance" v-bind="pageProps">
      <template #table-title>
        <el-space>
          <el-button v-permission="PermissionEnum.SYSTEM_ROLE_CREATE" type="primary" @click="showCreate">
            <template #icon>
              <Icon icon="ep:plus" />
            </template>
            {{ '添加' }}
          </el-button>
          <el-button v-permission="PermissionEnum.SYSTEM_ROLE_REMOVE" type="danger" @click="confirmRemove(selectedIds, true)">
            <template #icon>
              <Icon icon="ep:delete" />
            </template>
            {{ '批量删除' }}
          </el-button>
          <el-button v-permission="PermissionEnum.SYSTEM_ROLE_EXPORT" type="success" @click="confirmExport">
            <template #icon>
              <Icon icon="ep:download" />
            </template>
            {{ '导出' }}
          </el-button>
        </el-space>
      </template>
    </plus-page>
    <!-- 新增 -->
    <plus-dialog-form
      v-model:visible="createVisible"
      v-model="createValues"
      :dialog="createDialogProps"
      :form="createFormProps"
      @confirm="confirmCreate"
    />
    <!-- 更新 -->
    <plus-dialog-form
      v-model:visible="updateVisible"
      v-model="updateValues"
      :dialog="updateDialogProps"
      :form="updateFormProps"
      @confirm="confirmUpdate"
    />
    <!-- 分配菜单 -->
    <plus-dialog-form
      v-model:visible="assignMenuVisible"
      v-model="assignMenuValues"
      :dialog="assignMenuDialogProps"
      :form="assignMenuFormProps"
      @confirm="confirmAssignMenu"
    />
  </div>
</template>
