<script setup lang="ts">
/**
 * 表单设计区：按需加载体积较大的 form-create 设计器，并向父组件暴露规则读写。
 *
 * 设计器需在内容挂载后才能写规则，`setRules` 内部轮询最多 1 秒，避免父组件处理时序。
 */
import type { Component } from 'vue'
import type { IApprovalFormRule } from '~shared/types'
import { getCurrentInstance, markRaw, nextTick, onMounted, ref, shallowRef } from 'vue'

const app = getCurrentInstance()?.appContext.app
const designerComp = shallowRef<Component>()
const designerRef = ref<{ setRule: (rules: IApprovalFormRule[]) => void, getJson: () => string }>()

/**
 * 设计器体积较大（1.6MB），首次打开抽屉时再动态加载，不进主包。
 * 包的默认导出本身就是 FcDesigner 组件对象（自带 render），这里直接按组件渲染，
 * 不再依赖 `app.use` 注册的全局组件名，避免首次打开时 `<fc-designer>` 解析失败。
 * `app.use` 仍要调用一次：设计器内部组件之间靠全局注册互相解析。
 */
onMounted(async () => {
  if (designerComp.value) {
    return
  }

  const mod = await import('@form-create/designer')

  app?.use(mod.default)
  designerComp.value = markRaw(mod.default as unknown as Component)
})

/** 读取设计器当前规则：用 JSON 字符串转一次，去掉函数等不可序列化内容 */
function getRules(): IApprovalFormRule[] {
  const json = designerRef.value?.getJson()

  return json
    ? JSON.parse(json) as IApprovalFormRule[]
    : []
}

/** 写入规则：设计器尚未挂载时重试，最多等待 1 秒 */
async function setRules(rules: IApprovalFormRule[]) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    await nextTick()

    if (designerRef.value?.setRule) {
      designerRef.value.setRule(rules)
      return
    }

    await new Promise(resolve => setTimeout(resolve, 100))
  }
}

defineExpose({
  getRules,
  setRules,
})
</script>

<template>
  <div class="template-section__hint template-pane__hint">
    从左侧拖入组件，右侧配置标题与校验；字段名（field）即提交的键，上传附件统一存为私有文件
  </div>
  <component
    :is="designerComp"
    v-if="designerComp"
    ref="designerRef"
    height="600px"
  />
  <div v-else class="template-section__hint">
    设计器加载中…
  </div>
</template>
