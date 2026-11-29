import DOMPurify from 'dompurify'

/**
 * 清洗富文本内容，避免公告正文中的脚本在预览时执行
 */
export function sanitizeHtml(html?: string | null) {
  return html
    ? DOMPurify.sanitize(html)
    : ''
}
