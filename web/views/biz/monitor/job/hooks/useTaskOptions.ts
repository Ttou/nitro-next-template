import { ref } from 'vue'

interface ITaskOption {
  jobKey: string
  jobName: string
}

/** 加载可调度的任务处理器选项，供新增/编辑表单与筛选下拉使用 */
export function useTaskOptions() {
  const taskOptions = ref<ITaskOption[]>([])

  async function loadTaskOptions() {
    try {
      taskOptions.value = await Apis.MonitorJob.findTaskOptions()
    }
    catch {
      taskOptions.value = []
    }
  }

  return {
    taskOptions,
    loadTaskOptions,
  }
}
