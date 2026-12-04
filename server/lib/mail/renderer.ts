import type { MailRenderContext } from './mailable'
import { readFile, stat } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import ejs from 'ejs'

/** 字母、数字、`-`、`_`，允许用 `/` 分目录；不允许扩展名与 `..` */
const TEMPLATE_NAME = /^[\w-]+(?:\/[\w-]+)*$/
/** 语言标签：`zh`、`zh-CN`、`zh-Hant-TW` 等 */
const LOCALE = /^[A-Z0-9]{1,8}(?:[-_][A-Z0-9]{1,8})*$/i
const MAX_LOCALE_LENGTH = 35
const EXTENSIONS = {
  html: '.html',
  text: '.txt',
} as const

type TemplateKind = keyof typeof EXTENSIONS

interface CompiledTemplate {
  source: string
  kind: TemplateKind
  mtimeMs: number
  render: (data: Record<string, unknown>) => string
}

export class MailTemplateError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'MailTemplateError'
  }
}

export interface MailRendererOptions {
  /** 模板目录绝对路径 */
  dir: string
  /** 布局模板名，缺省不套布局 */
  layout?: string
  /** 生产缓存编译结果；开发按 mtime 失效，改模板无需重启 */
  cache: boolean
}

export interface RenderedTemplate {
  html: string
  text?: string
}

/**
 * EJS 模板渲染器，保持既有邮件模板的约定：
 * `name.<locale>.html → name.html` 候选顺序、layout 输出 `body` 变量、
 * `.txt` 作为纯文本副本、缺少文本布局时只渲染正文
 */
export class MailRenderer {
  private readonly dir: string
  private readonly layout?: string
  private readonly cache: boolean
  private readonly files = new Map<string, CompiledTemplate>()

  constructor(options: MailRendererOptions) {
    this.dir = resolve(options.dir)
    this.layout = options.layout
    this.cache = options.cache
  }

  async render(
    name: string,
    context: Record<string, unknown> = {},
    { locale }: MailRenderContext = {},
  ): Promise<RenderedTemplate> {
    this.assertName(name)
    this.assertLocale(locale)

    const htmlFile = await this.find(name, 'html', locale)
    if (!htmlFile) {
      throw new MailTemplateError(`模板不存在：${name}（${this.candidates(name, 'html', locale).join(', ')}）`)
    }

    const html = await this.renderFile(htmlFile, context, locale)
    const textFile = await this.find(name, 'text', locale)
    const text = textFile
      ? await this.renderFile(textFile, context, locale)
      : undefined

    return text === undefined
      ? { html }
      : { html, text }
  }

  private assertName(name: string) {
    if (!TEMPLATE_NAME.test(name)) {
      throw new MailTemplateError(`非法的模板名：${name}`)
    }
  }

  private assertLocale(locale?: string) {
    if (locale !== undefined && (locale.length > MAX_LOCALE_LENGTH || !LOCALE.test(locale))) {
      throw new MailTemplateError(`非法的模板语言：${locale}`)
    }
  }

  /** 正文套布局：html 布局缺失直接报错；text 布局可选，缺省返回正文 */
  private async renderFile(template: CompiledTemplate, context: Record<string, unknown>, locale?: string) {
    const body = template.render(context)

    if (this.layout === undefined) {
      return body
    }

    const layout = await this.find(this.layout, template.kind, locale)
    if (!layout) {
      if (template.kind === 'text') {
        return body
      }
      throw new MailTemplateError(`布局模板不存在：${this.layout}`)
    }

    // 布局用 `<%- body %>` 原样输出正文，不做二次转义
    return layout.render({
      ...context,
      body,
    })
  }

  /** `name.zh-CN.html`、`name.zh.html`、`name.html`：语言越具体越优先 */
  private candidates(name: string, kind: TemplateKind, locale?: string) {
    const tags: string[] = []
    for (
      let tag = locale ?? '';
      tag;
      tag = tag.slice(0, Math.max(tag.lastIndexOf('-'), tag.lastIndexOf('_'), 0))
    ) {
      tags.push(tag)
    }
    return [
      ...tags.map(tag => `${name}.${tag}${EXTENSIONS[kind]}`),
      `${name}${EXTENSIONS[kind]}`,
    ]
  }

  private async find(name: string, kind: TemplateKind, locale?: string) {
    for (const candidate of this.candidates(name, kind, locale)) {
      const template = await this.load(candidate, kind)
      if (template) {
        return template
      }
    }
    return undefined
  }

  private async load(file: string, kind: TemplateKind) {
    const path = join(this.dir, file)
    if (!path.startsWith(this.dir + sep)) {
      throw new MailTemplateError(`模板文件越界：${file}`)
    }

    const cached = this.files.get(file)
    if (cached) {
      if (this.cache) {
        return cached
      }
      const info = await stat(path).catch(() => undefined)
      if (info && info.mtimeMs === cached.mtimeMs) {
        return cached
      }
      this.files.delete(file)
    }

    const info = await stat(path).catch(() => undefined)
    if (!info || !info.isFile()) {
      return undefined
    }

    return this.read(path, file, kind, info.mtimeMs)
  }

  private async read(path: string, file: string, kind: TemplateKind, mtimeMs: number) {
    const source = await readFile(path, 'utf8')
    const template: CompiledTemplate = {
      source,
      kind,
      mtimeMs,
      // filename 让 EJS 的 include 与报错按模板目录解析
      render: ejs.compile(source, { filename: path }),
    }
    this.files.set(file, template)
    return template
  }
}
