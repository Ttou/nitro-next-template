<script setup lang="ts">
/**
 * 角色授权用户页：展示角色下已授权用户，支持添加授权与取消授权。
 * 角色 id 由角色列表页通过路由 query 传入。
 */
import type { PlusPageProps } from 'plus-pro-components'
import type { IFindAllocatedUserPageForRoleReqDto } from '~web/apis/globals'
import { Icon } from '@iconify/vue'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { useRoute } from 'vue-router'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { usePageInstance } from '~web/hooks'
import { toPayload } from '~web/utils'
import { useCreate } from './hooks'

const pageInstance = usePageInstance()
const selectedIds = ref<string[]>([])

const route = useRoute()

/** 当前角色 id，查询已授权用户与添加/取消授权都以此为准 */
const id = computed(() => route.query.id as string)

const pageProps = computed<PlusPageProps>(() => {
  return {
    columns: [
      {
        label: '账号',
        prop: 'userName',
        tableColumnProps: {
          align: 'center',
        },
      },
      {
        label: '昵称',
        prop: 'nickName',
        tableColumnProps: {
          align: 'center',
        },
      },
      {
        label: '手机',
        prop: 'phone',
        hideInSearch: true,
        tableColumnProps: {
          align: 'center',
        },
      },
      {
        label: '邮箱',
        prop: 'email',
        hideInSearch: true,
        tableColumnProps: {
          align: 'center',
        },
        minWidth: 180,
      },
      {
        label: '是否可用',
        prop: 'isAvailable',
        valueType: 'select',
        options: YesOrNoEnum.items,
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
        width: 180,
        tableColumnProps: {
          align: 'center',
        },
      },
    ],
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
            text: '取消授权',
            code: 'cancel',
            show: hasPermission(PermissionEnum.SYSTEM_ROLE_AUTH_UNALLOCATE_USER),
            props: { type: 'danger' },
            confirm: {
              message: ({ row }) => `确定取消授权【${row.userName}】吗？`,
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
      return await Apis.SystemRoleAuth.findAllocatedUserPage({
        data: toPayload<IFindAllocatedUserPageForRoleReqDto>({
          id: unref(id),
          ...params,
        }),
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

const { createVisible, createDialogProps, createPageProps, showCreate, confirmCreate } = useCreate({ pageInstance, id })

/** 取消授权：单条直接提交，批量需校验选中项并二次确认，成功后刷新列表 */
function confirmRemove(ids: string[], batch: boolean = false) {
  const handler = () => Apis.SystemRoleAuth.unallocateUser({
    data: {
      id: unref(id),
      ids,
    },
  })
    .then(() => {
      ElNotification.success({
        title: '通知',
        message: '取消授权成功',
      })
      pageInstance.value?.getList()
    })

  if (batch) {
    if (!selectedIds.value.length) {
      ElMessage.warning('请选择要取消授权的数据')
      return
    }

    ElMessageBox.confirm('确定取消授权选中的数据吗？', {
      type: 'warning',
      title: '提示',
    })
      .then(() => {
        handler()
      })
      .catch(() => {})
  }
  else {
    handler()
  }
}
</script>

<template>
  <div>
    <plus-page ref="pageInstance" v-bind="pageProps">
      <template #table-title>
        <el-space>
          <el-button v-permission="PermissionEnum.SYSTEM_ROLE_AUTH_ALLOCATE_USER" type="primary" @click="showCreate">
            <template #icon>
              <Icon icon="ep:plus" />
            </template>
            {{ '添加' }}
          </el-button>
          <el-button v-permission="PermissionEnum.SYSTEM_ROLE_AUTH_UNALLOCATE_USER" type="danger" @click="confirmRemove(selectedIds, true)">
            <template #icon>
              <Icon icon="ep:delete" />
            </template>
            {{ '批量取消授权' }}
          </el-button>
        </el-space>
      </template>
    </plus-page>
    <!-- 新增 -->
    <plus-dialog
      v-model="createVisible"
      v-bind="createDialogProps"
      @confirm="confirmCreate"
    >
      <plus-page v-bind="createPageProps" />
    </plus-dialog>
  </div>
</template>
