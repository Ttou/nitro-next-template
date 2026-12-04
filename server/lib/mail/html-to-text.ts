const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: '\'',
  nbsp: ' ',
  copy: '©',
  reg: '®',
  trade: '™',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  bull: '•',
  middot: '·',
  euro: '€',
  pound: '£',
  times: '×',
  zwnj: '',
  zwj: '',
}

function decodeEntities(text: string) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const code = entity[1] === 'x' || entity[1] === 'X'
        ? Number.parseInt(entity.slice(2), 16)
        : Number.parseInt(entity.slice(1), 10)
      return code > 0 && code <= 0x10FFFF && !(code >= 0xD800 && code <= 0xDFFF)
        ? String.fromCodePoint(code)
        : match
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match
  })
}

function stripTags(html: string) {
  return html.replace(/<[^>]*>/g, '')
}

function attributeValue(attributes: string, name: string) {
  const pattern = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')
  const match = pattern.exec(` ${attributes}`)
  if (!match) {
    return undefined
  }
  return decodeEntities(match[1] ?? match[2] ?? match[3] ?? '').trim()
}

/**
 * HTML 转纯文本，行为与 @nestjs/mail 的 text.util 保持一致：
 * 段落/标题空行分隔、列表项 `- `、单元格空格分隔、链接保留目标地址
 */
export function htmlToText(source: string) {
  let text = source
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(head|style|script|title)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/\s+/g, ' ')

  text = text.replace(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi, (_match, attributes: string, label: string) => {
    const href = attributeValue(attributes, 'href')
    const inner = stripTags(label).trim()
    if (!href || href.startsWith('#') || /^javascript:/i.test(href)) {
      return inner
    }
    const target = href.replace(/^mailto:/i, '')
    return !inner || inner === target || inner === href
      ? target
      : `${inner} (${target})`
  })

  text = text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<hr\b[^>]*>/gi, '\n\n----\n\n')
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<\/tr\s*>/gi, '\n')
    .replace(/<\/t[dh]\s*>/gi, ' ')
    .replace(/<\/(p|div|h[1-6]|table|ul|ol|blockquote|section|article|header|footer)\s*>/gi, '\n\n')
    .replace(/<(p|div|h[1-6]|table|ul|ol|blockquote)\b[^>]*>/gi, tag => (/^<div/i.test(tag)
      ? '\n'
      : '\n\n'))

  return decodeEntities(stripTags(text))
    .split('\n')
    .map(line => line.replace(/[ \t\u00A0]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
