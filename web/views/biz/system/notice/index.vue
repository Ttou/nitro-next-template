<script setup lang="ts">
import type { FieldValues, PlusColumn, PlusDialogProps, PlusFormProps, PlusPageProps } from 'plus-pro-components'
import { Icon } from '@iconify/vue'
import { ElMessage, ElMessageBox, ElNotification, ElTag } from 'element-plus'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, h, ref, unref } from 'vue'
import { createSystemNoticeReqSchema, updateSystemNoticeReqSchema } from '~shared/dtos'
import { NoticeStatusEnum, NoticeTypeEnum, PermissionEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { usePageInstance } from '~web/hooks'
import { emptyPayload, toPayload, zodFormRules } from '~web/utils'

defineOptions({
  name: 'SystemNotice',
})

const pageInstance = usePageInstance()
const selectedIds = ref<string[]>([])

const typeLabelMap = new Map(NoticeTypeEnum.items.map(item => [item.value, item.label]))
const statusLabelMap = new Map(NoticeStatusEnum.items.map(item => [item.value, item.label]))

const columns = computed<PlusColumn[]>(() => [
  {
    label: '公告标题',
    prop: 'noticeTitle',
    minWidth: 200,
    tableColumnProps: {
      align: 'center',
      showOverflowTooltip: true,
    },
  },
  {
    label: '公告类型',
    prop: 'noticeType',
    valueType: 'select',
    options: NoticeTypeEnum.items,
    tableColumnProps: {
      align: 'center',
    },
    render(value) {
      return h(ElTag, {
        type: value === NoticeTypeEnum.ANNOUNCEMENT
          ? 'success'
          : 'info',
      }, {
        default: () => typeLabelMap.get(value) ?? value,
      })
    },
  },
  {
    label: '状态',
    prop: 'status',
    valueType: 'select',
    options: NoticeStatusEnum.items,
    tableColumnProps: {
      align: 'center',
    },
    render(value) {
      return h(ElTag, {
        type: value === NoticeStatusEnum.NORMAL
          ? 'success'
          : 'danger',
      }, {
        default: () => statusLabelMap.get(value) ?? value,
      })
    },
  },
  {
    label: '公告内容',
    prop: 'noticeContent',
    hideInSearch: true,
    hideInTable: true,
    fieldProps: {
      type: 'textarea',
      rows: 8,
    },
  },
  {
    label: '备注',
    prop: 'remark',
    hideInSearch: true,
    fieldProps: {
      type: 'textarea',
      rows: 2,
    },
    tableColumnProps: {
      align: 'center',
      showOverflowTooltip: true,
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
            props: { type: 'primary' },
            onClick({ row }) {
              showPreview(row)
            },
          },
          {
            text: '编辑',
            code: 'update',
            show: hasPermission(PermissionEnum.SYSTEM_NOTICE_UPDATE),
            props: { type: 'success' },
            onClick({ row }) {
              showUpdate(row)
            },
          },
          {
            text: '删除',
            code: 'delete',
            show: hasPermission(PermissionEnum.SYSTEM_NOTICE_REMOVE),
            props: { type: 'warning' },
            confirm: {
              message: ({ row }) => `确定删除【${row.noticeTitle}】吗？`,
              options: {
                type: 'warning',
              },
            },
            onConfirm({ row }) {
              handleRemove([row.id])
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

      return await Apis.SystemNotice.findPage({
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

// 新增
const createVisible = ref(false)
const createValues = ref<Record<string, any>>(emptyPayload())
const createLoading = ref(false)

const createDialogProps = computed<PlusDialogProps>(() => ({
  title: '新增通知公告',
  width: '720px',
  confirmLoading: unref(createLoading),
  destroyOnClose: true,
}))

const createFormProps = computed<PlusFormProps>(() => ({
  labelWidth: '100px',
  labelPosition: 'right',
  columns: unref(columns),
  rules: zodFormRules(createSystemNoticeReqSchema()),
}))

function showCreate() {
  createValues.value = emptyPayload()
  createVisible.value = true
}

async function confirmCreate(values: FieldValues) {
  try {
    createLoading.value = true

    await Apis.SystemNotice.create({
      data: toPayload(values),
    })

    createVisible.value = false
    createLoading.value = false

    ElNotification.success({
      title: '通知',
      message: '新增成功',
    })

    pageInstance.value.getList()
  }
  catch {
    createLoading.value = false
  }
}

// 编辑
const updateVisible = ref(false)
const updateValues = ref<Record<string, any>>(emptyPayload())
const updateLoading = ref(false)

const updateDialogProps = computed<PlusDialogProps>(() => ({
  title: '编辑通知公告',
  width: '720px',
  confirmLoading: unref(updateLoading),
  destroyOnClose: true,
}))

const updateFormProps = computed<PlusFormProps>(() => ({
  labelWidth: '100px',
  labelPosition: 'right',
  columns: unref(columns),
  rules: zodFormRules(updateSystemNoticeReqSchema()),
}))

function showUpdate(row: Record<string, any>) {
  updateValues.value = {
    id: row.id,
    noticeTitle: row.noticeTitle,
    noticeType: row.noticeType,
    noticeContent: row.noticeContent,
    status: row.status,
    remark: row.remark,
  }
  updateVisible.value = true
}

async function confirmUpdate(values: FieldValues) {
  try {
    updateLoading.value = true

    await Apis.SystemNotice.update({
      data: toPayload(values),
    })

    updateVisible.value = false
    updateLoading.value = false

    ElNotification.success({
      title: '通知',
      message: '编辑成功',
    })

    pageInstance.value.getList()
  }
  catch {
    updateLoading.value = false
  }
}

// 预览
const previewVisible = ref(false)
const previewNotice = ref<Record<string, any>>(emptyPayload())

function showPreview(row: Record<string, any>) {
  previewNotice.value = row
  previewVisible.value = true
}

// 删除
function handleRemove(ids: string[]) {
  Apis.SystemNotice.remove({
    data: { ids },
  })
    .then(() => {
      ElNotification.success({
        title: '通知',
        message: '删除成功',
      })
      pageInstance.value.getList()
    })
}

function confirmRemove(ids: string[]) {
  if (!ids.length) {
    ElMessage.warning('请选择要删除的数据')
    return
  }

  ElMessageBox.confirm('确定删除选中的通知公告吗？', {
    type: 'warning',
    title: '提示',
  })
    .then(() => {
      handleRemove(ids)
    })
    .catch(() => {})
}
</script>

<template>
  <div class="auto-page">
    <plus-page ref="pageInstance" v-bind="pageProps">
      <template #table-title>
        <el-space>
          <el-button v-permission="PermissionEnum.SYSTEM_NOTICE_CREATE" type="primary" @click="showCreate">
            <template #icon>
              <Icon icon="ep:plus" />
            </template>
            {{ '添加' }}
          </el-button>
          <el-button v-permission="PermissionEnum.SYSTEM_NOTICE_REMOVE" type="danger" @click="confirmRemove(selectedIds)">
            <template #icon>
              <Icon icon="ep:delete" />
            </template>
            {{ '批量删除' }}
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

    <!-- 编辑 -->
    <plus-dialog-form
      v-model:visible="updateVisible"
      v-model="updateValues"
      :dialog="updateDialogProps"
      :form="updateFormProps"
      @confirm="confirmUpdate"
    />

    <!-- 预览 -->
    <el-dialog v-model="previewVisible" :title="previewNotice.noticeTitle" width="720px" append-to-body>
      <div class="notice-preview">
        <div class="notice-preview__meta">
          <ElTag :type="previewNotice.noticeType === NoticeTypeEnum.ANNOUNCEMENT ? 'success' : 'info'">
            {{ typeLabelMap.get(previewNotice.noticeType) ?? previewNotice.noticeType }}
          </ElTag>
          <ElTag :type="previewNotice.status === NoticeStatusEnum.NORMAL ? 'success' : 'danger'">
            {{ statusLabelMap.get(previewNotice.status) ?? previewNotice.status }}
          </ElTag>
          <span class="notice-preview__time">{{ previewNotice.createdAt }}</span>
        </div>
        <div class="notice-preview__content">
          {{ previewNotice.noticeContent }}
        </div>
        <div v-if="previewNotice.remark" class="notice-preview__remark">
          备注：{{ previewNotice.remark }}
        </div>
      </div>
      <template #footer>
        <el-button @click="previewVisible = false">
          关闭
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.notice-preview__meta {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 16px;
}

.notice-preview__time {
  margin-left: auto;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.notice-preview__content {
  min-height: 120px;
  padding: 16px;
  font-size: 14px;
  line-height: 1.8;
  white-space: pre-wrap;
  word-break: break-word;
  background: var(--el-fill-color-lighter);
  border-radius: 6px;
}

.notice-preview__remark {
  margin-top: 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
