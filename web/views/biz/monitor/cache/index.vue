<script setup lang="ts">
/**
 * 缓存监控页：分页浏览缓存键，支持查看缓存值、删除与清空缓存。
 * 缓存以 key 作为行主键，选中与删除均基于 key 而非 id。
 */
import type { PlusColumn, PlusPageProps } from 'plus-pro-components'
import { Icon } from '@iconify/vue'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, ref, unref } from 'vue'
import { PermissionEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { usePageInstance } from '~web/hooks'
import { toPayload } from '~web/utils'
import { useDetail, useRemove } from './hooks'

const pageInstance = usePageInstance()
const selectedIds = ref<string[]>([])

const columns = computed<PlusColumn[]>(() => [
  {
    label: '缓存键',
    prop: 'key',
    minWidth: 350,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '过期时间',
    prop: 'ttl',
    width: 200,
    valueType: 'date-picker',
    fieldProps: {
      type: 'datetimerange',
    },
    hideInSearch: true,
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
      rowKey: 'key',
      indexTableColumnProps: {
        label: '序号',
      },
      actionBar: {
        actionBarTableColumnProps: {
          align: 'center',
        },
        buttons: [
          {
            text: '详情',
            code: 'info',
            show: hasPermission(PermissionEnum.MONITOR_CACHE_FIND_BY_KEY),
            props: () => ({
              type: 'primary',
            }),
            onClick({ row }) {
              showDetail(row)
            },
          },
          {
            text: '删除',
            code: 'delete',
            show: hasPermission(PermissionEnum.MONITOR_CACHE_REMOVE),
            props: () => ({
              type: 'warning',
            }),
            confirm: {
              message: ({ row }) => `确定删除【${row.key}】吗？`,
              options: {
                type: 'warning',
              },
            },
            onConfirm({ row }) {
              confirmRemove([row.key])
            },
          },
        ],
      },
      onSelectionChange: (data: any[]) => {
        // 缓存没有 id，批量操作统一使用 key 标识
        selectedIds.value = Array.from(data, item => item.key)
      },
    },
    request: async (params) => {
      const _params = cloneDeep(params)

      return await Apis.MonitorCache.findPage({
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

const { detailVisible, detailValues, detailDialogProps, detailFormProps, showDetail, closeDetail } = useDetail({ columns })
const { confirmRemove, confirmClear } = useRemove({ pageInstance, selectedIds })
</script>

<template>
  <div class="auto-page">
    <plus-page ref="pageInstance" v-bind="pageProps">
      <template #table-title>
        <el-space>
          <el-button v-permission="PermissionEnum.MONITOR_CACHE_REMOVE" type="danger" @click="confirmRemove(selectedIds, true)">
            <template #icon>
              <Icon icon="ep:delete" />
            </template>
            {{ '批量删除' }}
          </el-button>
          <el-button v-permission="PermissionEnum.MONITOR_CACHE_CLEAR" type="danger" @click="confirmClear">
            <template #icon>
              <Icon icon="ep:delete" />
            </template>
            {{ '清空缓存' }}
          </el-button>
        </el-space>
      </template>
    </plus-page>
    <!-- 详情 -->
    <plus-dialog-form
      v-model:visible="detailVisible"
      v-model="detailValues"
      :dialog="detailDialogProps"
      :form="detailFormProps"
      @close="closeDetail"
    />
  </div>
</template>
