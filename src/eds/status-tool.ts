import { FILE_ID, type FileState } from '#eds/eds'
import type { EdsService } from '#eds/eds-service'
import { accountSourceLine } from '#eds/markdown'
import { ArgumentError } from '#errors/argument-error'
import { labelled, today } from '#markdown'
import type { Tool } from '#mcp/server'

const EXAMPLE_ID = '5b0c7f3e-2a41-4d8e-9c16-0f7a2e9b4d21'

/** What each code means, in the words of VMI's web-service specification (v2.01), for an answer to gloss it. */
const FILE_STATES: Record<string, string> = {
  '10': 'confirmed',
  '20': 'not confirmed yet',
  '30': 'removed',
  '40': 'can no longer be confirmed',
}
const DECLARATION_STATES: Record<string, string> = {
  '9': 'submitted, waiting for other declarations to be checked',
  '10': 'submitted',
  '21': 'accepted',
  '22': 'accepted with errors',
  '41': 'held',
  '100': 'annulled',
  '101': 'not accepted',
  '102': 'rejected',
  '103': 'rejected after a check',
  '115': 'submitted',
}
const ACTUALITY: Record<string, string> = {
  '10': 'current',
  '11': 'current, by a revision',
  '20': 'not current',
}

/** One state as VMI answers it: its code, its name, its date ('' where it gives none). */
type State = { code: string; name: string; date: string }

/** A state's line: its code, its name with the meaning the specification gives the code, its date. */
function stateLine(state: State, meanings: Record<string, string>): string {
  const meaning = meanings[state.code]
  const named = meaning === undefined ? state.name : `${state.name} (${meaning})`
  return [state.code, named, state.date].filter((part) => part !== '').join(', ')
}

function idFrom(args: Record<string, unknown>): string {
  const { id } = args
  if (typeof id !== 'string' || !FILE_ID.test(id)) {
    throw new ArgumentError(
      `id must be the file id VMI gave when the file was uploaded, such as ${EXAMPLE_ID}`,
    )
  }
  return id.toLowerCase()
}

function stateMarkdown(id: string, state: FileState): string {
  const lines: string[] = []
  const { file, declaration } = state
  if (file !== null) {
    lines.push(labelled('File', stateLine(file, FILE_STATES)))
    if (file.confirmedBy !== '') lines.push(labelled('Confirmed by', file.confirmedBy))
  }
  if (declaration === null) {
    lines.push(
      labelled('Declaration', 'none yet: EDS makes one from the file once a person confirms it'),
    )
  } else {
    lines.push(
      labelled('Declaration', stateLine(declaration, DECLARATION_STATES)),
      labelled(
        'Actuality',
        stateLine(
          { code: declaration.actualityCode, name: declaration.actualityName, date: '' },
          ACTUALITY,
        ),
      ),
    )
  }
  lines.push(labelled('VMI', state.message))
  const parts = [`## VMI EDS file ${id}`, lines.join('\n')]
  if (file?.code === '20') {
    parts.push(
      'Not filed yet: a person confirms it in EDS (https://deklaravimas.vmi.lt), Deklaravimas → Patvirtinti ' +
        'užpildytą formą, by the day VMI named when it was uploaded, or VMI deletes it.',
    )
  }
  return [...parts, accountSourceLine(today())].join('\n\n')
}

export function statusTool(eds: EdsService): Tool {
  return {
    name: 'vmi_eds_status',
    description:
      "One file this company's EDS web-service account uploaded to VMI, by the file id VMI gave it, answered in " +
      "Markdown with its state as VMI's CheckFileState answers it: the file's state (10 confirmed, 20 not " +
      'confirmed yet, 30 removed, 40 can no longer be confirmed) with its date and who confirmed it, and, once a ' +
      "person has confirmed it, the declaration's state (such as 10 submitted, 21 accepted, 22 accepted with " +
      "errors, 101 not accepted, 102 rejected) and whether it is current, each with VMI's own name for it. An id " +
      'VMI has no file for is an error. Without an EDS account (VMI_EDS_USER, VMI_EDS_PASSWORD and ' +
      'VMI_EDS_COMPANY_CODE) it answers how to set one up.',
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          pattern: FILE_ID.source,
          description: `The file id VMI gave the upload, such as ${EXAMPLE_ID}.`,
        },
      },
      required: ['id'],
    },
    annotations: {
      title: 'Read an EDS file state',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    async handle(args, signal) {
      eds.ready()
      const id = idFrom(args)
      const state = await eds.state(id, signal)
      return [{ type: 'text', text: stateMarkdown(id, state) }]
    },
  }
}
