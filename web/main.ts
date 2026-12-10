/* eslint-disable perfectionist/sort-imports */
// 共享 DTO 使用旧版装饰器，需先加载 Reflect metadata
import 'reflect-metadata'
// 性能补丁：包裹校验/转换的元数据仓库
import { patchClassTransformer } from '~shared/patches/class-transformer'
import { patchClassValidator } from '~shared/patches/class-validator'
import 'element-plus/dist/index.css'
import 'plus-pro-components/index.css'
import 'element-plus/theme-chalk/dark/css-vars.css'
import './assets/styles/main.css'
import './assets/styles/reset.css'
import './assets/styles/transition.css'
import './assets/styles/view-transition.css'
import './apis'

import ElementPlus from 'element-plus'
import PlusProComponents from 'plus-pro-components'
import { createApp } from 'vue'

import App from './App.vue'
import { setupDirectives } from './directives'
import { useIcons } from './hooks/useIcons'
import { router } from './router'
import { store } from './store'
import { setupTelemetry } from './telemetry'

// 等待补丁就绪后再挂载，确保首个表单校验已命中缓存
patchClassValidator()
// eslint-disable-next-line antfu/no-top-level-await
await patchClassTransformer()

setupTelemetry()

const app = createApp(App)

app.use(ElementPlus)
app.use(PlusProComponents)

app.use(store)
app.use(router)

setupDirectives(app)

useIcons()

app.mount('#app')
