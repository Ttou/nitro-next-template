/**
 * 审批附件上传：把设计器产出的 `upload` 规则接到项目现有的私有附件直传。
 *
 * 规则 JSON 里存不了函数，所以发起页渲染前统一给 upload 规则注入 `httpRequest` / `onSuccess`：
 * - `httpRequest` 走 `uploadDirect`（内容哈希秒传 + 预签名直传），统一存进 attachments 私有目录；
 * - `onSuccess` 把接口返回的文件记录写进 el-upload 列表项的 `value`，form-create 取值时优先读它，
 *   表单值因此是 `{ id, key, name }` 记录数组，而不是一个很快过期的地址。
 */
import type { UploadFile, UploadRequestOptions } from 'element-plus'
import type { IApprovalFormRule } from '~shared/types'
import { StorageBizEnum, StorageVisibilityEnum } from '~shared/enums'
import { uploadDirect } from '~web/utils'

/** 上传成功后写入表单值的文件记录，与 `shared/types` 的 `IApprovalFormFile` 对应 */
interface IUploadFileRecord {
  id: string
  key: string
  name: string
  uid: number
}

/** 私有附件没有可直接访问的地址，列表统一用文字模式展示文件名 */
const UPLOAD_LIST_TYPE = 'text'

async function requestUpload(options: UploadRequestOptions) {
  try {
    const result = await uploadDirect(options.file, {
      visibility: StorageVisibilityEnum.PRIVATE,
      biz: StorageBizEnum.ATTACHMENT,
    })

    options.onSuccess(result)
  }
  catch (error) {
    // el-upload 的错误回调要的是带 status / url 的 ajax 错误，业务错误补上这两个字段即可
    const failure = Object.assign(
      error instanceof Error
        ? error
        : new Error('附件上传失败'),
      { status: 0, method: 'PUT', url: '' },
    )

    options.onError(failure as Parameters<UploadRequestOptions['onError']>[0])
  }
}

/** el-upload 成功回调：写 `file.value`，form-create 的 upload 组件取它作为表单值 */
function acceptUpload(response: unknown, file: UploadFile) {
  const record = response as Partial<IUploadFileRecord> | undefined

  if (typeof record?.id !== 'string') {
    return
  }

  const target = file as UploadFile & { value?: IUploadFileRecord }

  target.value = {
    id: record.id,
    key: typeof record.key === 'string'
      ? record.key
      : '',
    name: typeof record.name === 'string'
      ? record.name
      : file.name,
    uid: file.uid,
  }
}

function injectUploadHandlers(rules: IApprovalFormRule[]) {
  for (const rule of rules) {
    if (rule.type === 'upload') {
      rule.props = {
        ...rule.props,
        listType: UPLOAD_LIST_TYPE,
        httpRequest: requestUpload,
        onSuccess: acceptUpload,
      }
    }

    if (rule.children?.length) {
      injectUploadHandlers(rule.children)
    }
  }
}

/** 复制一份规则并注入上传实现，避免改到接口返回的原始对象 */
export function withApprovalUploadRules(rules: IApprovalFormRule[]): IApprovalFormRule[] {
  const cloned = JSON.parse(JSON.stringify(rules)) as IApprovalFormRule[]

  injectUploadHandlers(cloned)

  return cloned
}
