<script setup lang="ts">
import type { PlusColumn, PlusPageProps } from 'plus-pro-components'
import { Icon } from '@iconify/vue'
import { computed, ref, unref } from 'vue'
import { PermissionEnum, YesOrNoEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { useImport, usePageInstance } from '~web/hooks'
import { listToTree } from '~web/utils'
import { useCreate, useExport, useRemove, useUpdate } from './hooks'

const pageInstance = usePageInstance()
const deptTree = ref<any[]>([])

const columns = computed<PlusColumn[]>(() => [
  {
    label: '上级部门',
    prop: 'parentId',
    valueType: 'tree-select',
    fieldProps: {
      data: unref(deptTree),
      nodeKey: 'id',
      props: {
        label: 'deptName',
        children: 'children',
      },
      checkStrictly: true,
      filterable: true,
    },
    hideInSearch: true,
    hideInTable: true,
  },
  {
    label: '部门名称',
    prop: 'deptName',
  },
  {
    label: '部门标识',
    prop: 'deptKey',
    fieldProps: {
      disabled: unref(updateVisible),
    },
    tableColumnProps: {
      align: 'center',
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
    fieldProps: {
      type: 'textarea',
      rows: 3,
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
      defaultExpandAll: true,
      actionBar: {
        actionBarTableColumnProps: {
          align: 'center',
        },
        buttons: [
          {
            text: '编辑',
            code: 'update',
            show: hasPermission(PermissionEnum.SYSTEM_DEPT_UPDATE),
            props: { type: 'success' },
            onClick({ row }) {
              showUpdate(row)
            },
          },
          {
            text: '删除',
            code: 'delete',
            show: hasPermission(PermissionEnum.SYSTEM_DEPT_REMOVE),
            props: {
              type: 'warning',
            },
            confirm: {
              message: ({ row }) => `确定删除【${row.deptName}】吗？`,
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
    },
    request: async ({ page, pageSize, ...rest }) => {
      const list = await Apis.SystemDept.findList({ data: rest })
      const data = listToTree(list)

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

async function getDeptTree() {
  const list = await Apis.SystemDept.findList({ data: { } })
  deptTree.value = listToTree(list)
}

const { createVisible, createValues, createDialogProps, createFormProps, showCreate, confirmCreate } = useCreate({ pageInstance, columns, getDeptTree })
const { updateVisible, updateValues, updateDialogProps, updateFormProps, showUpdate, confirmUpdate } = useUpdate({ pageInstance, columns, getDeptTree })
const { confirmRemove } = useRemove({ pageInstance })
const { confirmExport } = useExport({ pageInstance })
const { importVisible, importValues, importDialogProps, importFormProps, importTemplateLoading, exportTemplateLoading, showImport, exportTemplate, httpRequest, beforeUpload } = useImport({
  pageInstance,
  title: '导入部门',
  exportTemplateApi: () => Apis.SystemDept.exportTemplate({ responseType: 'blob' }),
  importTemplateApi: file => Apis.SystemDept.importTemplate({
    data: { file },
  }),
  onImported: getDeptTree,
})
</script>

<template>
  <div class="auto-page">
    <plus-page ref="pageInstance" v-bind="pageProps">
      <template #table-title>
        <el-space>
          <el-button v-permission="PermissionEnum.SYSTEM_DEPT_CREATE" type="primary" @click="showCreate">
            <template #icon>
              <Icon icon="ep:plus" />
            </template>
            {{ '添加' }}
          </el-button>
          <el-button v-permission="PermissionEnum.SYSTEM_DEPT_EXPORT" type="success" @click="confirmExport">
            <template #icon>
              <Icon icon="ep:download" />
            </template>
            {{ '导出' }}
          </el-button>
          <el-button v-permission="PermissionEnum.SYSTEM_DEPT_IMPORT" type="info" @click="showImport">
            <template #icon>
              <Icon icon="ep:upload" />
            </template>
            {{ '导入' }}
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
    <!-- 导入 -->
    <plus-dialog-form
      v-model:visible="importVisible"
      v-model="importValues"
      :dialog="importDialogProps"
      :form="importFormProps"
    >
      <template #plus-field-template>
        <el-button type="primary" :loading="exportTemplateLoading" @click="exportTemplate">
          <template #icon>
            <Icon icon="ep:download" />
          </template>
          {{ '下载' }}
        </el-button>
      </template>
      <template #plus-field-file>
        <el-upload
          v-loading="importTemplateLoading"
          element-loading-text="上传中..."
          class="upload-wrap"
          drag
          :http-request="httpRequest"
          :before-upload="beforeUpload"
          :show-file-list="false"
        >
          <Icon class="upload-icon" icon="ep:upload-filled" />
          <div class="el-upload__text">
            {{ '拖放文件或' }} <em>{{ '点击上传' }}</em>
          </div>
          <template #tip>
            <div class="el-upload__tip">
              {{ 'Excel 文件大小不能超过 10mb' }}
            </div>
          </template>
        </el-upload>
      </template>
    </plus-dialog-form>
  </div>
</template>

<style scoped>
.upload-wrap {
  width: 90%;
}

.upload-icon {
  margin-bottom: 16px;
  font-size: 67px;
  line-height: 50px;
  color: var(--el-text-color-placeholder);
}
</style>
