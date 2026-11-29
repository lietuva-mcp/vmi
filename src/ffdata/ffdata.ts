import { escaped } from '#eds/soap'

/**
 * FFData, the XML VMI's forms are written in (ABBYY eFormFiller's format, as EDS takes it): the form it fills, how
 * its pages group, and every page's every field, in the order the form's MXFD template defines them. One file is one
 * declaration.
 */

/** A field and its value, written as VMI's forms write values: text, YYYY-MM-DD, 1234 or 1234,56, digits. */
export type Field = readonly [name: string, value: string]

/** One page: the page definition it fills (GPM313, FR0608…) and every field that definition has. */
export type Page = { definition: string; fields: readonly Field[] }

/** A group of pages, as DocumentPages lists them: its name and its pages. */
export type Group = { name: string; pages: readonly string[] }

/** Who made the file, and when, as its root element says. */
export type Made = { app: string; login: string; on: string }

export type Declaration = { formDefId: string; group: Group; pages: readonly Page[]; made: Made }

function group(of: Group): string {
  const pages = of.pages.map((page) => `<ListPage>${escaped(page)}</ListPage>`).join('')
  return `<Group Name="${escaped(of.name)}"><ListPages>${pages}</ListPages></Group>`
}

function page(of: Page, number: number): string {
  const fields = of.fields
    .map(([name, value]) => `<Field Name="${escaped(name)}">${escaped(value)}</Field>`)
    .join('')
  return (
    `<Page PageDefName="${escaped(of.definition)}" PageNumber="${number}">` +
    `<Fields Count="${of.fields.length}">${fields}</Fields></Page>`
  )
}

/** The declaration as an FFData file, UTF-8 without a BOM. */
export function ffdata(declaration: Declaration): string {
  const { made } = declaration
  const pages = declaration.pages.map((p, at) => page(p, at + 1)).join('')
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    `<FFData Version="1" CreatedByApp="${escaped(made.app)}" CreatedByLogin="${escaped(made.login)}" ` +
    `CreatedOn="${escaped(made.on)}">` +
    `<Form FormDefId="${escaped(declaration.formDefId)}" FormLocation="">` +
    `<DocumentPages>${group(declaration.group)}</DocumentPages>` +
    `<Pages Count="${declaration.pages.length}">${pages}</Pages>` +
    '</Form></FFData>'
  )
}

/** One page's declaration in the group every one of these forms has: "Visa forma", the whole form. */
export function onePage(formDefId: string, page: Page, made: Made): Declaration {
  return { formDefId, group: { name: 'Visa forma', pages: [page.definition] }, pages: [page], made }
}
