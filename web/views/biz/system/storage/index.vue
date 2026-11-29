<script setup lang="ts">
import type { PlusColumn, PlusPageProps } from 'plus-pro-components'
import { Icon } from '@iconify/vue'
import { ElMessage, ElMessageBox, ElNotification, ElTag } from 'element-plus'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, h, ref, unref } from 'vue'
import { PermissionEnum, StorageBizEnum, StorageVisibilityEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { usePageInstance } from '~web/hooks'
import { toPayload } from '~web/utils'

const pageInstance = usePageInstance()
const selectedIds = ref<string[]>([])

const bizLabelMap = new Map(StorageBizEnum.items.map(item => [item.value, item.label]))
const visibilityLabelMap = new Map(StorageVisibilityEnum.items.map(item => [item.value, item.label]))

function formatSize(size: number) {
  const units = ['B', 'KB', 'MB', 'GB']
  let value = size
  let index = 0

  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index++
  }

  return `${index === 0 ? value : value.toFixed(1)} ${units[index]}`
}

const columns = computed<PlusColumn[]>(() => [
  {
    label: '文件名',
    prop: 'originalName',
    minWidth: 200,
    tableColumnProps: {
      align: 'center',
      showOverflowTooltip: true,
    },
  },
  {
    label: '业务类型',
    prop: 'biz',
    minWidth: 100,
    valueType: 'select',
    options: StorageBizEnum.items,
    render(value) {
      return h(ElTag, { type: 'info' }, {
        default: () => bizLabelMap.get(value) ?? value,
      })
    },
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '可见性',
    prop: 'visibility',
    minWidth: 100,
    valueType: 'select',
    options: StorageVisibilityEnum.items,
    render(value) {
      return h(ElTag, {
        type: value === StorageVisibilityEnum.PUBLIC
          ? 'success'
          : 'info',
      }, {
        default: () => visibilityLabelMap.get(value) ?? value,
      })
    },
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '文件类型',
    prop: 'contentType',
    minWidth: 160,
    valueType: 'text',
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '大小',
    prop: 'size',
    minWidth: 100,
    render(value) {
      return formatSize(Number(value))
    },
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '上传者',
    prop: 'ownerName',
    minWidth: 120,
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '创建时间',
    prop: 'createdAt',
    width: 200,
    valueType: 'date-picker',
    fieldProps: {
      type: 'datetimerange',
    },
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
            text: '预览',
            code: 'preview',
            props: () => ({
              type: 'primary',
            }),
            onClick({ row }) {
              previewFile(row.id)
            },
          },
          {
            text: '删除',
            code: 'delete',
            show: hasPermission(PermissionEnum.SYSTEM_STORAGE_REMOVE),
            props: () => ({
              type: 'warning',
            }),
            confirm: {
              message: ({ row }) => `确定删除文件【${row.originalName}】吗？删除后不可恢复。`,
              options: {
                type: 'warning',
              },
            },
            onConfirm({ row }) {
              remove([row.id])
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

      return await Apis.Storage.findPage({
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

async function previewFile(id: string) {
  const { url } = await Apis.Storage.getFileUrl({
    pathParams: { id },
  })

  window.open(url, '_blank', 'noopener')
}

function remove(ids: string[]) {
  Apis.Storage.remove({
    data: { ids },
  }).then(() => {
    ElNotification.success({
      title: '通知',
      message: '删除成功',
    })
    pageInstance.value.getList()
  })
}

function confirmRemove() {
  if (!selectedIds.value.length) {
    ElMessage.warning('请选择要删除的文件')
    return
  }

  ElMessageBox.confirm('确定删除选中的文件吗？删除后不可恢复。', {
    type: 'warning',
    title: '提示',
  })
    .then(() => {
      remove([...selectedIds.value])
    })
    .catch(() => {})
}
</script>

<template>
  <div class="auto-page">
    <plus-page ref="pageInstance" v-bind="pageProps">
      <template #table-title>
        <el-space>
          <el-button v-permission="PermissionEnum.SYSTEM_STORAGE_REMOVE" type="danger" @click="confirmRemove">
            <template #icon>
              <Icon icon="ep:delete" />
            </template>
            {{ '批量删除' }}
          </el-button>
        </el-space>
      </template>
    </plus-page>
  </div>
</template>
