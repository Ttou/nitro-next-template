<script setup lang="ts">
/**
 * 系统用户管理页：用户列表、增删改、重置密码、启用禁用与导入导出。
 * 表单中的部门/岗位/角色选项在页面挂载时一次性加载，用户头像走直传并支持裁剪。
 */
import type { UploadRawFile } from 'element-plus'
import type { PlusColumn, PlusPageProps } from 'plus-pro-components'
import { Icon } from '@iconify/vue'
import { ElAvatar, ElImage, ElMessage, ElSwitch, ElTag, ElUpload } from 'element-plus'
import { computed, h, onMounted, ref, unref, useTemplateRef } from 'vue'
import { useRoute } from 'vue-router'
import { PermissionEnum, StorageBizEnum, StorageVisibilityEnum, YesOrNoEnum } from '~shared/enums'
import { AvatarCropper } from '~web/components'
import { hasPermission } from '~web/directives'
import { useImport, usePageInstance } from '~web/hooks'
import { useDict } from '~web/hooks/useDict'
import { useUserStore } from '~web/store'
import { dictToOptions, listToTree, toPayload, uploadDirect } from '~web/utils'
import { useCreate, useExport, useRemove, useResetPassword, useToggleAvailable, useUpdate } from './hooks'

const pageInstance = usePageInstance()
const selectedIds = ref<string[]>([])
const dict = useDict(['sys.user.sex'])
const userStore = useUserStore()
const { togglingId, toggleAvailable } = useToggleAvailable({ pageInstance })
const avatarCropperRef = useTemplateRef<{ open: (file: File) => void }>('avatarCropperRef')

// 保存 plus-form 注入的 onChange，裁剪完成后再回填表单值
let avatarChangeHandler: ((value: unknown) => void) | undefined

const route = useRoute()

const sexDictOptions = computed(() => dictToOptions(dict.value.get('sys.user.sex')))

/** 头像上传（新增 / 编辑用户表单复用） */
function handleAvatarChange(file: UploadRawFile, onChange: (value: unknown) => void) {
  // 5MB 为头像上限，超过直接拦截，避免裁剪与上传耗时过长
  if (file.size > 5 * 1024 * 1024) {
    ElMessage.error('头像不能超过 5MB')
    return false
  }

  avatarChangeHandler = onChange
  avatarCropperRef.value?.open(file)

  // 阻止 el-upload 默认上传，实际由裁剪组件触发 uploadAvatar
  return false
}

/** 裁剪完成后直传公开存储并开启压缩，成功后将地址回填到表单 */
async function uploadAvatar(file: File) {
  const res = await uploadDirect(file, {
    visibility: StorageVisibilityEnum.PUBLIC,
    biz: StorageBizEnum.AVATAR,
    compress: true,
  })

  if (res.url) {
    avatarChangeHandler?.(res.url)
  }
}

const roleOptions = ref<{ label: string, value: string }[]>([])
const postOptions = ref<{ label: string, value: string }[]>([])
const deptTreeOptions = ref<any[]>([])

function mapDeptOptions(nodes: any[]): any[] {
  return nodes.map(node => ({
    value: node.id,
    label: node.deptName,
    children: node.children
      ? mapDeptOptions(node.children)
      : undefined,
  }))
}

function renderTags(names?: string[]) {
  if (!names || names.length === 0) {
    return h('span')
  }

  return h('div', names.map(name => h(ElTag, {
    size: 'small',
    type: 'info',
    style: 'margin: 2px 4px 2px 0;',
  }, () => name)))
}

// 角色/岗位下拉数量有限，用较大 pageSize 一次性取全，避免额外分页请求
onMounted(async () => {
  const [rolePage, postPage, deptList] = await Promise.all([
    Apis.SystemRole.findPage({
      data: { page: 1, pageSize: 1000 },
    }),
    Apis.SystemPost.findPage({
      data: { page: 1, pageSize: 1000 },
    }),
    Apis.SystemDept.findList({ data: {} }),
  ])

  roleOptions.value = rolePage.data.map(item => ({ label: item.roleName, value: item.id }))
  postOptions.value = postPage.data.map(item => ({ label: item.postName, value: item.id }))
  deptTreeOptions.value = mapDeptOptions(listToTree(deptList))
})

const columns = computed<PlusColumn[]>(() => [
  // 账号在编辑态禁用；密码仅在新增时展示
  {
    label: '账号',
    prop: 'userName',
    fieldProps: {
      disabled: unref(updateVisible),
    },
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '密码',
    prop: 'password',
    fieldProps: {
      type: 'password',
    },
    hideInSearch: true,
    hideInTable: true,
    hideInForm: unref(updateVisible),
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
    tableColumnProps: {
      align: 'center',
    },
    minWidth: 120,
  },
  {
    label: '邮箱',
    prop: 'email',
    tableColumnProps: {
      align: 'center',
    },
    minWidth: 180,
  },
  {
    label: '部门',
    prop: 'deptId',
    valueType: 'tree-select',
    hideInTable: true,
    hideInForm: true,
    fieldProps: {
      data: deptTreeOptions.value,
      checkStrictly: true,
      clearable: true,
      filterable: true,
    },
  },
  {
    label: '所属部门',
    prop: 'depts',
    hideInSearch: true,
    hideInForm: true,
    minWidth: 160,
    tableColumnProps: {
      align: 'center',
    },
    render: (value?: { deptName: string }[]) => renderTags(value?.map(item => item.deptName)),
  },
  {
    label: '所属岗位',
    prop: 'posts',
    hideInSearch: true,
    hideInForm: true,
    minWidth: 140,
    tableColumnProps: {
      align: 'center',
    },
    render: (value?: { postName: string }[]) => renderTags(value?.map(item => item.postName)),
  },
  {
    label: '所属角色',
    prop: 'roles',
    hideInSearch: true,
    hideInForm: true,
    minWidth: 160,
    tableColumnProps: {
      align: 'center',
    },
    render: (value?: { roleName: string }[]) => renderTags(value?.map(item => item.roleName)),
  },
  {
    label: '部门',
    prop: 'deptIds',
    valueType: 'tree-select',
    hideInSearch: true,
    hideInTable: true,
    fieldProps: {
      data: deptTreeOptions.value,
      multiple: true,
      checkStrictly: true,
      clearable: true,
      filterable: true,
    },
  },
  {
    label: '岗位',
    prop: 'postIds',
    valueType: 'select',
    options: postOptions,
    fieldProps: {
      multiple: true,
      clearable: true,
    },
    hideInSearch: true,
    hideInTable: true,
  },
  {
    label: '角色',
    prop: 'roleIds',
    valueType: 'select',
    options: roleOptions,
    fieldProps: {
      multiple: true,
      clearable: true,
    },
    hideInSearch: true,
    hideInTable: true,
  },
  {
    label: '性别',
    prop: 'sex',
    valueType: 'select',
    options: sexDictOptions,
    tableColumnProps: {
      align: 'center',
    },
  },
  {
    label: '头像',
    prop: 'avatar',
    valueType: 'img',
    hideInSearch: true,
    tableColumnProps: {
      align: 'center',
    },
    renderField: (value, onChange) => h(
      ElUpload,
      {
        class: 'user-avatar-uploader',
        accept: 'image/jpeg,image/png,image/gif,image/webp,image/avif',
        showFileList: false,
        beforeUpload: (file: UploadRawFile) => handleAvatarChange(file, onChange),
      },
      () => h(
        ElAvatar,
        {
          class: 'user-avatar-uploader__avatar',
          src: typeof value === 'string' && value
            ? value
            : undefined,
          size: 80,
          fit: 'cover',
          alt: '头像',
        },
        () => h(Icon, { icon: 'ep:plus', class: 'user-avatar-uploader__icon' }),
      ),
    ),
    render: value => typeof value === 'string' && value
      ? h(ElImage, {
          class: 'plus-display-item__image',
          src: value,
          fit: 'cover',
          previewTeleported: true,
          previewSrcList: [value],
        })
      : h('span'),
  },
  {
    label: '是否可用',
    prop: 'isAvailable',
    hideInSearch: true,
    hideInForm: true,
    tableColumnProps: {
      align: 'center',
    },
    minWidth: 100,
    render: (value, { row }) => h(ElSwitch, {
      modelValue: value === YesOrNoEnum.YES,
      loading: togglingId.value === row.id,
      // 无权限或操作自己时禁用，防止把自身账号禁用
      disabled: !hasPermission(PermissionEnum.SYSTEM_USER_TOGGLE_AVAILABLE) || row.id === userStore.user?.id,
      onChange: (next: string | number | boolean) => toggleAvailable({
        row,
        value: Boolean(next),
      }),
    }),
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

const plusPageProps = computed<PlusPageProps>(() => {
  return {
    columns: unref(columns),
    search: {
      showNumber: 3,
      // 支持从其他页面带 userName 跳转时自动带入搜索条件
      defaultValues: {
        userName: route.query.userName,
      },
    },
    defaultPageInfo: {
      page: 1,
      pageSize: 20,
    },
    table: {
      width: '100%',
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
            text: '重置密码',
            code: 'resetPassword',
            show: hasPermission(PermissionEnum.SYSTEM_USER_RESET_PASSWORD),
            props: { type: 'primary' },
            onClick({ row }) {
              showReset(row)
            },
          },
          {
            text: '编辑',
            code: 'update',
            show: hasPermission(PermissionEnum.SYSTEM_USER_UPDATE),
            props: { type: 'success' },
            onClick({ row }) {
              showUpdate(row)
            },
          },
          {
            text: '删除',
            code: 'delete',
            show: hasPermission(PermissionEnum.SYSTEM_USER_REMOVE),
            props: row => ({
              type: 'warning',
              // 拥有系统内置角色（sys. 前缀）的用户禁止删除
              disabled: row.roles.some((item: { roleKey: string }) => item.roleKey.includes('sys.')),
            }),
            confirm: {
              message: ({ row }) => `确定删除【${row.nickName}】吗？`,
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
      return await Apis.SystemUser.findPage({
        data: toPayload(params),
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

const { createVisible, createValues, createDrawerProps, showCreate, confirmCreate } = useCreate({ pageInstance, columns })
const { updateVisible, updateValues, updateDrawerProps, showUpdate, confirmUpdate } = useUpdate({ pageInstance, columns })
const { resetVisible, resetValues, resetDialogProps, resetFormProps, showReset, confirmReset } = useResetPassword({ pageInstance })
const { confirmRemove } = useRemove({ pageInstance, selectedIds })
const { confirmExport } = useExport({ pageInstance })
const { importVisible, importValues, importDialogProps, importFormProps, importTemplateLoading, exportTemplateLoading, showImport, exportTemplate, httpRequest, beforeUpload } = useImport({
  pageInstance,
  title: '导入用户',
  exportTemplateApi: () => Apis.SystemUser.exportTemplate({ responseType: 'blob' }),
  importTemplateApi: file => Apis.SystemUser.importTemplate({
    data: { file },
  }),
})
</script>

<template>
  <div class="auto-page">
    <plus-page ref="pageInstance" v-bind="plusPageProps">
      <template #table-title>
        <el-space>
          <el-button v-permission="PermissionEnum.SYSTEM_USER_CREATE" type="primary" @click="showCreate">
            <template #icon>
              <Icon icon="ep:plus" />
            </template>
            {{ '添加' }}
          </el-button>
          <el-button v-permission="PermissionEnum.SYSTEM_USER_REMOVE" type="danger" @click="confirmRemove(selectedIds, true)">
            <template #icon>
              <Icon icon="ep:delete" />
            </template>
            {{ '批量删除' }}
          </el-button>
          <el-button v-permission="PermissionEnum.SYSTEM_USER_EXPORT" type="success" @click="confirmExport">
            <template #icon>
              <Icon icon="ep:download" />
            </template>
            {{ '导出' }}
          </el-button>
          <el-button v-permission="PermissionEnum.SYSTEM_USER_IMPORT" type="info" @click="showImport">
            <template #icon>
              <Icon icon="ep:upload" />
            </template>
            {{ '导入' }}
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
    <!-- 重置密码 -->
    <plus-dialog-form
      v-model:visible="resetVisible"
      v-model="resetValues"
      :dialog="resetDialogProps"
      :form="resetFormProps"
      @confirm="confirmReset"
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
        <ElUpload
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
        </ElUpload>
      </template>
    </plus-dialog-form>
    <AvatarCropper ref="avatarCropperRef" @cropped="uploadAvatar" />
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

.user-avatar-uploader :deep(.el-upload) {
  cursor: pointer;

  display: flex;
  align-items: center;
  justify-content: center;

  width: 80px;
  height: 80px;
  border: 1px dashed var(--el-border-color);
  border-radius: 50%;

  transition: var(--el-transition-duration-fast);
}

.user-avatar-uploader :deep(.el-upload:hover) {
  border-color: var(--el-color-primary);
}

.user-avatar-uploader__avatar {
  --el-avatar-bg-color: transparent;
}

.user-avatar-uploader__icon {
  font-size: 24px;
  color: var(--el-text-color-placeholder);
}
</style>
