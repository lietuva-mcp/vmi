import type { Made } from '#ffdata/ffdata'
import { type Month, monthText } from '#ffdata/period'
import { VERSION } from '#version'

/** Who made a file, as its root element says: this server, the day it was made. */
export function madeOn(day: string): Made {
  return { app: `lietuva-mcp-vmi ${VERSION}`, login: 'lietuva-mcp', on: day }
}

/** The name and description EDS lists an upload under: the form and its month, such as GPM313 2026-10. */
export function listedAs(form: string, month: Month): { name: string; description: string } {
  const title = `${form} ${monthText(month)}`
  return { name: `${title}.ffdata`, description: title }
}
