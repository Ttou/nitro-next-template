<script setup lang="ts">
/**
 * 邮件日志页：查看系统外发邮件记录，支持按条件筛选、删除日志与发送测试邮件。
 */
import type { FormInstance } from 'element-plus'
import type { PlusColumn, PlusPageProps } from 'plus-pro-components'
import { Icon } from '@iconify/vue'
import { ElNotification, ElTag } from 'element-plus'
import { cloneDeep } from 'es-toolkit/compat'
import { computed, h, ref, unref } from 'vue'
import { sendTestMailReqSchema } from '~shared/dtos'
import { MailStatusEnum, MailTypeEnum, PermissionEnum } from '~shared/enums'
import { hasPermission } from '~web/directives'
import { usePageInstance } from '~web/hooks'
import { toPayload, zodFormRules } from '~web/utils'

defineOptions({
  name: 'SystemMail',
})

const pageInstance = usePageInstance()

const typeLabelMap = new Map(MailTypeEnum.items.map(item => [item.value, item.label]))
const statusLabelMap = new Map(MailStatusEnum.items.map(item => [item.value, item.label]))

const columns = computed<PlusColumn[]>(() => [
  {
    label: '收件人',
    prop: 'toAddress',
    minWidth: 200,
    tableColumnProps: {
      align: 'center',
      showOverflowTooltip: true,
    },
  },
  {
    label: '邮件类型',
    prop: 'mailType',
    valueType: 'select',
    options: MailTypeEnum.items,
    tableColumnProps: {
      align: 'center',
    },
    render(value) {
      return typeLabelMap.get(value) ?? value
    },
  },
  {
    label: '主题',
    prop: 'subject',
    minWidth: 180,
    tableColumnProps: {
      align: 'center',
      showOverflowTooltip: true,
    },
  },
  {
    label: '状态',
    prop: 'status',
    valueType: 'select',
    options: MailStatusEnum.items,
    tableColumnProps: {
      align: 'center',
    },
    render(value) {
      return h(ElTag, {
        type: value === MailStatusEnum.SENT
          ? 'success'
          : value === MailStatusEnum.FAILED
            ? 'danger'
            : 'info',
      }, {
        default: () => statusLabelMap.get(value) ?? value,
      })
    },
  },
  {
    label: '尝试次数',
    prop: 'attempts',
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '失败原因',
    prop: 'errorMsg',
    hideInSearch: true,
    minWidth: 200,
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
      indexTableColumnProps: {
        label: '序号',
      },
      actionBar: {
        actionBarTableColumnProps: {
          align: 'center',
        },
        buttons: [
          {
            text: '删除',
            code: 'delete',
            show: hasPermission(PermissionEnum.MONITOR_MAIL_REMOVE),
            props: { type: 'warning' },
            confirm: {
              message: ({ row }) => `确定删除【${row.toAddress}】的邮件日志吗？`,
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
    },
    request: async (params) => {
      const _params = cloneDeep(params)

      // 日期区间转换为后端约定的 beginTime/endTime
      if (_params.createdAt) {
        Reflect.set(_params, 'beginTime', _params.createdAt[0])
        Reflect.set(_params, 'endTime', _params.createdAt[1])
      }

      Reflect.deleteProperty(_params, 'createdAt')

      return await Apis.SystemMailLog.findPage({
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

// 测试发送
const testVisible = ref(false)
const testLoading = ref(false)
const testFormRef = ref<FormInstance>()
const testForm = ref({ to: '' })
const testRules = zodFormRules(sendTestMailReqSchema())

/** 打开测试弹窗时清空收件人，避免上次输入残留 */
function showTest() {
  testForm.value = { to: '' }
  testVisible.value = true
}

/** 校验邮箱格式后发送测试邮件，成功后刷新日志列表以便看到最新记录 */
async function confirmTest() {
  const valid = await testFormRef.value?.validate().catch(() => false)

  if (!valid) {
    return
  }

  try {
    testLoading.value = true

    await Apis.SystemMail.test({
      data: toPayload(testForm.value),
    })

    testVisible.value = false

    ElNotification.success({
      title: '通知',
      message: '测试邮件已发送',
    })

    pageInstance.value.getList()
  }
  catch {}
  finally {
    testLoading.value = false
  }
}

// 删除
function handleRemove(ids: string[]) {
  Apis.SystemMailLog.remove({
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
</script>

<template>
  <div class="auto-page">
    <plus-page ref="pageInstance" v-bind="pageProps">
      <template #table-title>
        <el-space>
          <el-button v-permission="PermissionEnum.MONITOR_MAIL_TEST" type="primary" @click="showTest">
            <template #icon>
              <Icon icon="ep:promotion" />
            </template>
            {{ '发送测试邮件' }}
          </el-button>
        </el-space>
      </template>
    </plus-page>

    <el-dialog v-model="testVisible" title="发送测试邮件" width="420px" append-to-body>
      <el-form ref="testFormRef" :model="testForm" :rules="testRules" label-width="80px">
        <el-form-item label="收件邮箱" prop="to">
          <el-input v-model="testForm.to" placeholder="请输入收件邮箱" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="testVisible = false">
          取消
        </el-button>
        <el-button type="primary" :loading="testLoading" @click="confirmTest">
          发送
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>
