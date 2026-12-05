import { describe, expect, it } from 'vitest'
import { detectUploadContentType, resolveUploadContentType } from '~server/lib/file-signature'

const ascii = (text: string) => new Uint8Array([...text].map(char => char.charCodeAt(0)))

describe('resolveUploadContentType', () => {
  it('白名单类型采用声明值并补全后缀', () => {
    expect(resolveUploadContentType(' IMAGE/PNG ')).toEqual({ contentType: 'image/png', extension: '.png' })
  })

  it('office 文档统一按 zip 容器处理', () => {
    const docx = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    expect(resolveUploadContentType(docx)).toEqual({ contentType: 'application/zip', extension: '.zip' })
  })

  it('未知或缺失类型回落到二进制', () => {
    expect(resolveUploadContentType('text/html')).toEqual({ contentType: 'application/octet-stream', extension: '' })
    expect(resolveUploadContentType()).toEqual({ contentType: 'application/octet-stream', extension: '' })
  })
})

describe('detectUploadContentType', () => {
  it('按文件头识别常见格式', () => {
    expect(detectUploadContentType(new Uint8Array([
      0x89,
      0x50,
      0x4E,
      0x47,
      0x0D,
      0x0A,
      0x1A,
      0x0A,
    ]))).toBe('image/png')
    expect(detectUploadContentType(new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0]))).toBe('image/jpeg')
    expect(detectUploadContentType(ascii('%PDF-1.7'))).toBe('application/pdf')
    expect(detectUploadContentType(ascii('GIF89a'))).toBe('image/gif')
  })

  it('zip 容器识别为 application/zip', () => {
    expect(detectUploadContentType(new Uint8Array([0x50, 0x4B, 0x03, 0x04]))).toBe('application/zip')
  })

  it('识别 AVIF 品牌', () => {
    const bytes = new Uint8Array([
      0x00,
      0x00,
      0x00,
      0x1C,
      ...ascii('ftypavif'),
    ])
    expect(detectUploadContentType(bytes)).toBe('image/avif')
  })

  it('无法识别时返回 undefined', () => {
    expect(detectUploadContentType(new Uint8Array([0x00, 0x01, 0x02, 0x03]))).toBeUndefined()
  })
})
