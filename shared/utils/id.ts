/**
 * 主键生成：UUID v7（按时间有序），以 generateId 对外暴露，供实体 onCreate 使用。
 */
import { v7 } from 'uuid'

export {
  v7 as generateId,
}
