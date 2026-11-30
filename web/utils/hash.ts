import { createSHA256 } from 'hash-wasm'

/** 计算哈希时的分块大小，避免大文件整体读入内存 */
const HASH_CHUNK_SIZE = 4 * 1024 * 1024

/**
 * 计算文件内容 SHA-256
 *
 * 用于秒传与去重；按块读取，1 GB 文件也不会造成明显内存占用。
 */
export async function hashFile(file: File) {
  const hasher = await createSHA256()
  hasher.init()

  for (let offset = 0; offset < file.size; offset += HASH_CHUNK_SIZE) {
    const chunk = await file
      .slice(offset, offset + HASH_CHUNK_SIZE)
      .arrayBuffer()

    hasher.update(new Uint8Array(chunk))
  }

  return hasher.digest('hex')
}
