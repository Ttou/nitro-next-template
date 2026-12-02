<script setup lang="ts">
/**
 * 富文本编辑器
 *
 * 基于 wangEditor，`v-model` 直接绑定 HTML 字符串；工具栏隐藏全屏与视频分组，
 * 图片走系统公开直传（压缩后落对象存储）而非 wangEditor 默认的 base64 内嵌，
 * 内容高度固定 400px，卸载时销毁实例以释放编辑器的 DOM 与事件监听。
 */
import type { IDomEditor, IEditorConfig, IToolbarConfig } from '@wangeditor-next/editor'
import { Editor, Toolbar } from '@wangeditor-next/editor-for-vue'
import { ElMessage } from 'element-plus'
import { onBeforeUnmount, shallowRef } from 'vue'
import { StorageBizEnum, StorageVisibilityEnum } from '~shared/enums'
import { uploadDirect } from '~web/utils'
import '@wangeditor-next/editor/dist/css/style.css'

defineOptions({
  name: 'RichEditor',
})

/** 编辑器输出的 HTML 内容 */
const modelValue = defineModel<string>({ default: '' })

/** 编辑器实例仅供工具栏使用，无需深层响应式 */
const editorRef = shallowRef<IDomEditor>()

/** 图片大小上限，与单文件直传接口的限制保持一致 */
const IMAGE_MAX_SIZE = 20 * 1024 * 1024

const toolbarConfig: Partial<IToolbarConfig> = {
  excludeKeys: ['fullScreen', 'group-video'],
}

/**
 * 图片上传：复用系统直传能力（公开 + 图片分类 + 服务端压缩），
 * 成功后把公开地址插入正文，避免 base64 撑大公告内容。
 */
async function uploadImage(file: File, insertFn: (src: string) => void) {
  try {
    const res = await uploadDirect(file, {
      visibility: StorageVisibilityEnum.PUBLIC,
      biz: StorageBizEnum.IMAGE,
      compress: true,
    })

    if (!res.url) {
      throw new Error('图片上传后未返回访问地址')
    }

    // wangEditor 的图片节点只保留 src/alt/href 等已知属性，data-* 会在序列化时丢失；
    // 这里把文件 id 放在 URL fragment 中作为兼容标记，浏览器请求图片时不会发送 fragment
    insertFn(`${res.url}#${res.id}`)
  }
  catch (error) {
    ElMessage.error(
      error instanceof Error
        ? error.message
        : '图片上传失败',
    )
  }
}

const editorConfig: Partial<IEditorConfig> = {
  placeholder: '请输入公告内容',
  MENU_CONF: {
    uploadImage: {
      allowedFileTypes: ['image/*'],
      maxFileSize: IMAGE_MAX_SIZE,
      customUpload: uploadImage,
    },
  },
}

function handleCreated(editor: IDomEditor) {
  editorRef.value = editor
}

onBeforeUnmount(() => {
  editorRef.value?.destroy()
})
</script>

<template>
  <div class="rich-editor">
    <Toolbar
      class="rich-editor__toolbar"
      :editor="editorRef"
      :default-config="toolbarConfig"
    />
    <div class="rich-editor__content">
      <Editor
        v-model="modelValue"
        :default-config="editorConfig"
        @on-created="handleCreated"
      />
    </div>
  </div>
</template>

<style scoped>
.rich-editor {
  z-index: 10;
  width: 100%;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
}

.rich-editor__toolbar {
  border-bottom: 1px solid var(--el-border-color);
}

.rich-editor__content {
  overflow: hidden;
  height: 400px;
}
</style>
