/**
 * 图片尺寸探测：只解析文件头，不解码像素数据。
 *
 * 用于在 `loadImage` 之前拦截超大图片：压缩后的字节数有上限（请求体限制），
 * 但解码后的像素数没有上限，一张 20MB 的 PNG 就能解出数百兆像素并撑爆内存。
 * 无法识别的格式返回 null，由调用方在解码后补一次尺寸校验。
 */
import { Buffer } from 'node:buffer'

export interface ImageSize {
  width: number
  height: number
}

/** PNG：IHDR 块固定在签名之后，宽高为 4 字节大端 */
function probePng(buffer: Buffer): ImageSize | null {
  if (buffer.length < 24) {
    return null
  }

  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  }
}

/** GIF：宽高为 2 字节小端，位于逻辑屏幕描述符 */
function probeGif(buffer: Buffer): ImageSize | null {
  if (buffer.length < 10) {
    return null
  }

  return {
    width: buffer.readUInt16LE(6),
    height: buffer.readUInt16LE(8),
  }
}

/** BMP：宽高为 4 字节有符号小端，高度为负表示自上而下存储 */
function probeBmp(buffer: Buffer): ImageSize | null {
  if (buffer.length < 26) {
    return null
  }

  const height = buffer.readInt32LE(22)

  return {
    width: Math.abs(buffer.readInt32LE(18)),
    height: Math.abs(height),
  }
}

/** WebP：按 VP8 / VP8L / VP8X 三种块分别解析 */
function probeWebp(buffer: Buffer): ImageSize | null {
  if (buffer.length < 30) {
    return null
  }

  const chunk = buffer.toString('latin1', 12, 16)

  if (chunk === 'VP8X') {
    // 扩展块：宽高各占 24 位，值为实际尺寸减一
    return {
      width: 1 + buffer.readUIntLE(24, 3),
      height: 1 + buffer.readUIntLE(27, 3),
    }
  }

  if (chunk === 'VP8 ') {
    // 有损：帧起始码 0x9D 0x01 0x2A 之后是 14 位宽高
    if (buffer[23] !== 0x9D || buffer[24] !== 0x01 || buffer[25] !== 0x2A) {
      return null
    }

    return {
      width: buffer.readUInt16LE(26) & 0x3FFF,
      height: buffer.readUInt16LE(28) & 0x3FFF,
    }
  }

  if (chunk === 'VP8L') {
    // 无损：0x2F 之后 4 字节按位存放宽高减一，各 14 位
    if (buffer[20] !== 0x2F) {
      return null
    }

    const bits = buffer.readUInt32LE(21)

    return {
      width: 1 + (bits & 0x3FFF),
      height: 1 + ((bits >> 14) & 0x3FFF),
    }
  }

  return null
}

/** JPEG：逐段扫描到 SOFn（帧头），宽高为 2 字节大端 */
function probeJpeg(buffer: Buffer): ImageSize | null {
  let offset = 2

  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xFF) {
      return null
    }

    const marker = buffer[offset + 1]

    // 填充字节
    if (marker === 0xFF) {
      offset += 1
      continue
    }

    // SOF0-SOF15 中排除 DHT(0xC4)、JPG(0xC8)、DAC(0xCC)
    if (marker >= 0xC0 && marker <= 0xCF && marker !== 0xC4 && marker !== 0xC8 && marker !== 0xCC) {
      return {
        height: buffer.readUInt16BE(offset + 5),
        width: buffer.readUInt16BE(offset + 7),
      }
    }

    // 无长度字段的标记
    if (marker === 0x01 || (marker >= 0xD0 && marker <= 0xD9)) {
      offset += 2
      continue
    }

    if (offset + 4 > buffer.length) {
      return null
    }

    offset += 2 + buffer.readUInt16BE(offset + 2)
  }

  return null
}

/**
 * 探测图片宽高，识别不了或数据不完整时返回 null。
 *
 * 只覆盖常见格式（PNG / JPEG / GIF / BMP / WebP）；AVIF、HEIC 等容器格式的头部结构复杂，
 * 这里不做解析，调用方需要在解码后再次校验尺寸。
 */
export function probeImageSize(buffer: Buffer): ImageSize | null {
  if (buffer.length < 4) {
    return null
  }

  // PNG：89 50 4E 47 0D 0A 1A 0A
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) {
    return probePng(buffer)
  }

  // JPEG：FF D8
  if (buffer[0] === 0xFF && buffer[1] === 0xD8) {
    return probeJpeg(buffer)
  }

  const head = buffer.toString('latin1', 0, 6)

  // GIF：GIF87a / GIF89a
  if (head.startsWith('GIF8')) {
    return probeGif(buffer)
  }

  // BMP：BM
  if (head.startsWith('BM')) {
    return probeBmp(buffer)
  }

  // WebP：RIFF....WEBP
  if (head.startsWith('RIFF') && buffer.toString('latin1', 8, 12) === 'WEBP') {
    return probeWebp(buffer)
  }

  return null
}
