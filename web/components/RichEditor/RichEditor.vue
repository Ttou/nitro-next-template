<script setup lang="ts">
/**
 * 富文本编辑器
 *
 * 基于 wangEditor，`v-model` 直接绑定 HTML 字符串；工具栏隐藏全屏与视频分组，
 * 内容高度固定 400px，卸载时销毁实例以释放编辑器的 DOM 与事件监听。
 */
import type { IDomEditor, IEditorConfig, IToolbarConfig } from '@wangeditor-next/editor'
import { Editor, Toolbar } from '@wangeditor-next/editor-for-vue'
import { onBeforeUnmount, shallowRef } from 'vue'
import '@wangeditor-next/editor/dist/css/style.css'

defineOptions({
  name: 'RichEditor',
})

/** 编辑器输出的 HTML 内容 */
const modelValue = defineModel<string>({ default: '' })

/** 编辑器实例仅供工具栏使用，无需深层响应式 */
const editorRef = shallowRef<IDomEditor>()

const toolbarConfig: Partial<IToolbarConfig> = {
  excludeKeys: ['fullScreen', 'group-video'],
}

const editorConfig: Partial<IEditorConfig> = {
  placeholder: '请输入公告内容',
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
  height: 400px;
  overflow: hidden;
}
</style>
