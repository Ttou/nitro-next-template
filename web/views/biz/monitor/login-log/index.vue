<script setup lang="ts">
/**
 * 登录日志页：记录登录请求的 IP、状态、耗时等，支持详情查看、删除、清空与导出。
 * 查询条件中的用户信息与时间区间需整理成后端扁平入参。
 */
import type { PlusColumn, PlusPageProps } from 'plus-pro-components'
import { Icon } from '@iconify/vue'
import { ElLink, ElText } from 'element-plus'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, h, ref, unref } from 'vue'
import { useRouter } from 'vue-router'
import { PermissionEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { usePageInstance } from '~web/hooks'
import { toPayload } from '~web/utils'
import { useLogOperations } from '../hooks/useLogOperations'
import { useDetail } from './hooks'

const router = useRouter()
const pageInstance = usePageInstance()
const selectedIds = ref<string[]>([])

const columns = computed<PlusColumn[]>(() => [
  {
    label: '请求IP',
    prop: 'ip',
    minWidth: 100,
    valueType: 'text',
    fieldProps: {
      type: 'info',
    },
    tableColumnProps: {
      align: 'center',
    },
    hideInSearch: true,
  },
  {
    label: '请求地点',
    prop: 'location',
    minWidth: 120,
    valueType: 'text',
    fieldProps: {
      type: 'info',
    },
    tableColumnProps: {
      align: 'center',
    },
    hideInSearch: true,
  },
  {
    label: '请求状态',
    prop: 'status',
    minWidth: 100,
    valueType: 'tag',
    fieldProps: value => ({
      type: value === 200
        ? 'success'
        : 'danger',
    }),
    tableColumnProps: {
      align: 'center',
    },
    hideInSearch: true,
  },
  {
    label: '登录人账号',
    prop: 'userName',
    minWidth: 150,
    render(value) {
      // 账号作为链接跳转到用户管理页，并带入账号搜索条件
      return h(
        ElLink,
        {
          type: 'primary',
          onClick: () => router.push({
            path: '/system/user',
            query: { userName: value },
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
    label: '耗时',
    prop: 'costTime',
    renderField(value) {
      return h(
        ElText,
        { type: 'warning' },
        {
          default: () => `${value} ms`,
        },
      )
    },
    hideInSearch: true,
    hideInTable: true,
  },
  {
    label: '操作时间',
    prop: 'operateTime',
    width: 200,
    valueType: 'date-picker',
    fieldProps: {
      type: 'datetimerange',
    },
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '登录密钥',
    prop: 'token',
    valueType: 'textarea',
    fieldProps: {
      rows: 4,
      readonly: true,
      placeholder: '无',
    },
    hideInSearch: true,
    hideInTable: true,
  },
  {
    label: '错误信息',
    prop: 'errorMsg',
    valueType: 'textarea',
    fieldProps: {
      rows: 4,
      readonly: true,
      placeholder: '无',
    },
    hideInSearch: true,
    hideInTable: true,
  },
  {
    label: '用户代理',
    prop: 'userAgent',
    valueType: 'textarea',
    fieldProps: value => ({
      rows: 4,
      readonly: true,
      placeholder: '无',
      value: typeof value === 'string'
        ? value
        : JSON.stringify(value),
    }),
    hideInSearch: true,
    hideInTable: true,
  },
])

/** 将表单里的用户对象与时间区间拍平为后端可识别的查询参数 */
function buildParams(params: Record<string, any>) {
  const _params = cloneDeep(params)

  if (_params.user?.userName) {
    Reflect.set(_params, 'userName', _params.user.userName)
  }

  if (_params.user?.nickName) {
    Reflect.set(_params, 'nickName', _params.user.nickName)
  }

  if (_params?.operateTime) {
    Reflect.set(_params, 'beginTime', _params.operateTime[0])
    Reflect.set(_params, 'endTime', _params.operateTime[1])
  }

  Reflect.deleteProperty(_params, 'user')
  Reflect.deleteProperty(_params, 'operateTime')

  return _params
}

const pageProps = computed<PlusPageProps>(() => {
  return {
    columns: unref(columns),
    search: {
      showNumber: 3,
      labelWidth: 100,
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
            text: '详情',
            code: 'info',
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
            show: hasPermission(PermissionEnum.MONITOR_LOGIN_LOG_REMOVE),
            props: () => ({
              type: 'warning',
            }),
            confirm: {
              message: '确定删除该登录日志吗？',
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
      return await Apis.MonitorLoginLog.findPage({
        data: toPayload(buildParams(params)),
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
const { remove, confirmRemove, confirmClear, confirmExport } = useLogOperations({
  apis: Apis.MonitorLoginLog,
  pageInstance,
  selectedIds,
  buildParams,
})
</script>

<template>
  <div class="auto-page">
    <plus-page ref="pageInstance" v-bind="pageProps">
      <template #table-title>
        <el-space>
          <el-button v-permission="PermissionEnum.MONITOR_LOGIN_LOG_REMOVE" type="danger" @click="confirmRemove">
            <template #icon>
              <Icon icon="ep:delete" />
            </template>
            {{ '批量删除' }}
          </el-button>
          <el-button v-permission="PermissionEnum.MONITOR_LOGIN_LOG_CLEAR" type="danger" plain @click="confirmClear">
            <template #icon>
              <Icon icon="ep:delete-filled" />
            </template>
            {{ '清空' }}
          </el-button>
          <el-button v-permission="PermissionEnum.MONITOR_LOGIN_LOG_EXPORT" type="success" @click="confirmExport">
            <template #icon>
              <Icon icon="ep:download" />
            </template>
            {{ '导出' }}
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
