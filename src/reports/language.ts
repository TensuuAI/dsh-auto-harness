import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

/** Same shape as the client locale id. Region tags such as zh-CN are allowed. */
const LOCALE_ID = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/u

const NAMES: { [key: string]: string } = {
  en: 'English',
  ja: 'Japanese',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  ru: 'Russian',
  pt: 'Portuguese',
}

/**
 * A locale tag the client can send.
 * Anything else is ignored so a bad body does not change the remembered language.
 */
export function normalizeReportLocale(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const tag = value.trim()
  if (!LOCALE_ID.test(tag)) return undefined
  return tag
}

/** The language a check should write in. An unknown tag stays in the instruction as itself. */
export function reportLanguageName(locale: string | undefined): string {
  const tag = normalizeReportLocale(locale) ?? 'en'
  const key = tag.toLowerCase()
  if (key === 'zh' || key.startsWith('zh-cn') || key.startsWith('zh-hans')) return 'Simplified Chinese'
  if (key.startsWith('zh-tw') || key.startsWith('zh-hk') || key.startsWith('zh-hant')) return 'Traditional Chinese'
  const primary = key.split('-')[0] ?? key
  return NAMES[primary] ?? `the language for locale ${tag}`
}

const FILE_VERSION = 1

/**
 * Last interface language the client reported.
 * Manual checks send it on the request. Automatic checks use the remembered value.
 */
export class ReportLanguage {
  private locale = 'en'

  constructor(private readonly path: string | undefined) {
    this.locale = this.read() ?? 'en'
  }

  current(): string {
    return this.locale
  }

  remember(value: unknown): void {
    const next = normalizeReportLocale(value)
    if (next === undefined || next === this.locale) return
    this.locale = next
    this.save()
  }

  private read(): string | undefined {
    if (this.path === undefined) return undefined
    try {
      const parsed: unknown = JSON.parse(readFileSync(this.path, 'utf8'))
      if (typeof parsed !== 'object' || parsed === null) return undefined
      return normalizeReportLocale((parsed as { locale?: unknown }).locale)
    } catch {
      return undefined
    }
  }

  private save(): void {
    if (this.path === undefined) return
    try {
      mkdirSync(dirname(this.path), { recursive: true })
      const temporary = `${this.path}.${String(process.pid)}.tmp`
      writeFileSync(temporary, `${JSON.stringify({ v: FILE_VERSION, locale: this.locale })}\n`, { mode: 0o600 })
      renameSync(temporary, this.path)
      chmodSync(this.path, 0o600)
    } catch {
      // A missed write must not stop the check.
    }
  }
}
