import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

/**
 * A form's fields as VMI's MXFD template defines them, extracted 2026-11-29 from the template itself (its URL and
 * sha256 are in the file): the FormDefId, the page groups, and every FieldDataDef in order with its type.
 */
type TemplateField = {
  name: string
  type: 'Text' | 'Decimal' | 'Date' | 'Checkmark' | 'Radiogroup'
  readOnly: boolean
  required: boolean
  decimals?: number
  list?: string[]
  items?: string[]
}

export type Template = {
  form: string
  version: string
  formDefId: string
  groups: { name: string; pages: string[] }[]
  pages: { name: string; fields: TemplateField[] }[]
}

export function template(form: string): Template {
  const file = new URL(`../../fixtures/eds/templates/${form}.json`, import.meta.url)
  return JSON.parse(readFileSync(file, 'utf8')) as Template
}

export type Page = { name: string; fields: [name: string, value: string][] }

/** An FFData file's pages, each its fields in the order the file has them. */
export function pagesOf(ffdata: string): Page[] {
  return [...ffdata.matchAll(/<Page PageDefName="([^"]+)" PageNumber="\d+">(.*?)<\/Page>/gs)].map(
    ([, name, body]) => ({
      name: name ?? '',
      fields: [...(body ?? '').matchAll(/<Field Name="([^"]+)">([^<]*)<\/Field>/g)].map(
        ([, n, v]): [string, string] => [n ?? '', v ?? ''],
      ),
    }),
  )
}

/** A page's fields by name. */
export function fieldsOf(ffdata: string): Map<string, string> {
  return new Map(pagesOf(ffdata)[0]?.fields ?? [])
}

/** How a value of each type is written, as the template's types and the forms' scripts read them. */
function valueMatches(field: TemplateField, value: string): boolean {
  if (value === '')
    return !field.required && field.type !== 'Checkmark' && field.type !== 'Radiogroup'
  if (field.list !== undefined) return field.list.includes(value)
  switch (field.type) {
    case 'Decimal':
      return field.decimals === 0 ? /^-?\d+$/.test(value) : /^-?\d+,\d{2}$/.test(value)
    case 'Date':
      return /^\d{4}-\d{2}-\d{2}$/.test(value)
    case 'Checkmark':
      return value === '0' || value === '1'
    case 'Radiogroup':
      return Number(value) >= 1 && Number(value) <= (field.items?.length ?? 0)
    case 'Text':
      return true
  }
}

/** The file is the template's form: its FormDefId, its groups, its pages, and every field in order, well written. */
export function assertFollows(ffdata: string, form: string): void {
  const expected = template(form)
  assert.match(
    ffdata,
    new RegExp(`<Form FormDefId="${expected.formDefId.replace(/[{}]/g, '\\$&')}" FormLocation="">`),
  )
  const groups = [
    ...ffdata.matchAll(/<Group Name="([^"]+)"><ListPages>(.*?)<\/ListPages><\/Group>/g),
  ].map(([, name, pages]) => ({
    name: name ?? '',
    pages: [...(pages ?? '').matchAll(/<ListPage>([^<]+)<\/ListPage>/g)].map(
      ([, page]) => page ?? '',
    ),
  }))
  assert.deepEqual(groups, expected.groups)
  const pages = pagesOf(ffdata)
  assert.deepEqual(
    pages.map((page) => page.name),
    expected.pages.map((page) => page.name),
  )
  for (const [at, page] of expected.pages.entries()) {
    const ours = pages[at]?.fields ?? []
    assert.deepEqual(
      ours.map(([name]) => name),
      page.fields.map((field) => field.name),
      `${page.name}: the template's fields, in its order`,
    )
    assert.match(ffdata, new RegExp(`<Fields Count="${page.fields.length}">`))
    for (const field of page.fields) {
      const value = ours.find(([name]) => name === field.name)?.[1] ?? ''
      assert.ok(
        valueMatches(field, value),
        `${page.name} ${field.name} (${field.type}): "${value}"`,
      )
    }
  }
}
