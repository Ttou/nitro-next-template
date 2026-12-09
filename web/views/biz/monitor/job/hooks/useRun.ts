import { ElNotification } from 'element-plus'

/** 手动执行任务：入队即返回成功，执行结果在调度日志中查看 */
export function useRun() {
  function run(id: string) {
    Apis.MonitorJob.run({
      data: { id },
    })
      .then(() => {
        ElNotification.success({
          title: '通知',
          message: '已提交执行，结果请稍后在调度日志中查看',
        })
      })
  }

  return {
    run,
  }
}
