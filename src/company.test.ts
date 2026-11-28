import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { today } from '#markdown'
import { OVERSIZED, UNKNOWN } from '#test/fake-api'
import { closeWorlds, quick, type World } from '#test/world'

afterEach(closeWorlds)

async function company(made: World, code: string): Promise<string> {
  const answer = await made.client.call('vmi_company', { code })
  assert.equal(answer.isError, false, answer.text)
  return answer.text
}

/** One `###` part of an answer, its heading to the next part's or the source line. */
function part(got: string, heading: string): string {
  const from = got.indexOf(`\n### ${heading}\n`)
  assert.ok(from >= 0, `no ${heading} in ${got}`)
  const rest = got.slice(from + 1)
  const to = rest.search(/\n(?:### |_Source: )/)
  return rest.slice(0, to)
}

const SOURCE_LINE =
  '_Source: Valstybinė mokesčių inspekcija, Mokesčių mokėtojų registras (open data, data.gov.lt/datasets/607), ' +
  'Juridinių asmenų mokestinė nepriemoka (open data, data.gov.lt/datasets/1202) and Juridinių asmenų sumokėti ' +
  'mokesčiai (open data, data.gov.lt/datasets/673); activity names: Valstybės duomenų agentūra, EVRK 2 red. ' +
  `(open data, data.gov.lt/datasets/1927), CC BY 4.0, read ${today()}._`

// Telia Lietuva, AB, as the API answered on 2026-11-28: registered, no arrears, six years of taxes paid.
test('a company without arrears is its register entry, no arrears, and its taxes paid per year', async () => {
  const got = await company(await quick(), '121215434')
  assert.equal(
    got,
    [
      '## Telia Lietuva, AB (121215434)',
      '',
      '### Taxpayer register',
      '',
      '**Taxpayer types:** Akcinės bendrovės',
      '**Registered:** 1998-10-06',
      '**Deregistered:** —',
      '**VAT code:** LT212154314',
      '**VAT registered:** 1994-05-01',
      '**VAT deregistered:** —',
      '**Taxpayer groups:** none',
      '',
      '| EVRK code | Economic activity | Main | Since |',
      '| --- | --- | --- | --- |',
      '| 631000 | Duomenų apdorojimo, interneto serverių paslaugų (prieglobos) ir susijusi veikla; interneto vartų paslaugų veikla | yes | 2025-01-01 |',
      '| 611000 | Laidinio ryšio paslaugų veikla | no | 2025-01-01 |',
      '',
      '### Tax arrears',
      '',
      'VMI lists no tax arrears for it.',
      '',
      '### Taxes paid',
      '',
      '| Year | Through month | Amount (EUR) |',
      '| --- | --- | --- |',
      '| 2026 | 10 | 94214248.09 |',
      '| 2025 | 12 | 103667660.49 |',
      '| 2024 | 12 | 91034271.52 |',
      '| 2023 | 12 | 84668488.27 |',
      '| 2022 | 12 | 67228122.31 |',
      '| 2021 | 12 | 66955543.58 |',
      '',
      SOURCE_LINE,
    ].join('\n'),
  )
})

test('the source line names each dataset and its licence', async () => {
  const got = await company(await quick(), '121215434')
  assert.ok(got.endsWith(`\n\n${SOURCE_LINE}`), got)
})

// UAB "Smagus šurmulys": part of its arrears deferred under an agreement, part of that overdue too.
test('a company in arrears answers what it owes, overdue and deferred, as of VMI last updating it', async () => {
  const got = await company(await quick(), '304259462')
  assert.equal(
    part(got, 'Tax arrears'),
    [
      '### Tax arrears',
      '',
      '**Total (EUR):** 4440.97',
      '**Overdue (EUR):** 2962.22',
      '**Deferred (EUR):** 2219.88',
      '**Deferred and overdue (EUR):** 741.13',
      '**As of:** 2026-11-25',
      '',
    ].join('\n'),
  )
  const entry = part(got, 'Taxpayer register')
  assert.match(entry, /\n\*\*VAT code:\*\* LT100010180416\n/)
  assert.match(entry, /\n\*\*Taxpayer types:\*\* Uždarosios akcinės bendrovės\n/)
})

// Its activity since 2025 is in the register, but the open data links it to no EVRK class.
test('an activity the open data links to no classifier is answered with no code, not left out', async () => {
  const got = await company(await quick(), '304259462')
  assert.match(
    part(got, 'Taxpayer register'),
    /\n\| EVRK code \| Economic activity \| Main \| Since \|\n\| --- \| --- \| --- \| --- \|\n\| — \| — \| yes \| 2025-01-01 \|\n$/,
  )
})

// UAB "ARVASA" left the register of legal entities in 2015: VMI's register no longer holds it, its arrears list does.
test('an entity no longer in the taxpayer register still answers its arrears', async () => {
  const got = await company(await quick(), '122901824')
  assert.match(
    got,
    /^## Uždaroji akcinė bendrovė "ARVASA" \(122901824\)\n/,
    'named as the arrears list names it',
  )
  assert.equal(
    part(got, 'Taxpayer register'),
    "### Taxpayer register\n\nVMI's taxpayer register no longer holds it.\n",
  )
  assert.match(part(got, 'Tax arrears'), /\n\*\*Total \(EUR\):\*\* 20\.03\n/)
  assert.match(part(got, 'Tax arrears'), /\n\*\*Deferred \(EUR\):\*\* 0\n/)
  assert.match(part(got, 'Tax arrears'), /\n\*\*As of:\*\* 2026-03-27\n/)
  assert.equal(part(got, 'Taxes paid'), '### Taxes paid\n\nVMI lists no taxes paid by it.\n')
  assert.ok(got.endsWith(`\n\n${SOURCE_LINE}`), 'the source line last')
})

// Bariūnų ŽŪB: one current activity over five rows, in a VAT group since 2003, a land tax payer.
test("an entry is its current activities and groups once each, not the register's rows", async () => {
  const got = await company(await quick(), '157562515')
  assert.equal(
    part(got, 'Taxpayer register'),
    [
      '### Taxpayer register',
      '',
      '**Taxpayer types:** Žemės mokesčio mokėtojai',
      '**Registered:** 1996-12-15',
      '**Deregistered:** —',
      '**VAT code:** LT575625113',
      '**VAT registered:** 1994-08-01',
      '**VAT deregistered:** —',
      '',
      '| EVRK code | Economic activity | Main | Since |',
      '| --- | --- | --- | --- |',
      '| 015000 | Mišrusis žemės ūkis | yes | 2025-01-01 |',
      '',
      '| Taxpayer group | Since |',
      '| --- | --- |',
      '| Taikoma speciali PVM apmokestinamojo momento nustatymo tvarka | 2003-05-01 |',
      '',
    ].join('\n'),
  )
  assert.match(
    part(got, 'Taxes paid'),
    /\n\| 2026 \| 10 \| 310816\.32 \|\n\| 2025 \| 12 \| 617166\.49 \|\n\| 2024 \| 12 \| 578766\.98 \|\n\| 2022 \| 12 \| 605208\.58 \|\n\| 2021 \| 12 \| 413772\.06 \|\n$/,
  )
})

test('no answer is JSON', async () => {
  const made = await quick()
  for (const code of ['121215434', '304259462', '122901824', '157562515']) {
    const got = await company(made, code)
    assert.throws(() => JSON.parse(got), SyntaxError, got)
  }
})

test('a code no dataset holds is an error that says so, after asking each of them', async () => {
  const { client, api } = await quick()
  const answer = await client.call('vmi_company', { code: UNKNOWN })
  assert.equal(answer.isError, true, answer.text)
  assert.match(answer.text, /111111111/)
  assert.match(answer.text, /no legal entity/)
  assert.equal(api.seen.length, 3, api.seen.join('\n'))
})

test('a code sent as a number is taken too', async () => {
  const answer = await (await quick()).client.call('vmi_company', { code: 121215434 })
  assert.equal(answer.isError, false, answer.text)
  assert.match(answer.text, /^## Telia Lietuva, AB \(121215434\)\n/)
})

test('each dataset is asked once, by the filter the API reads, and nothing is sorted by it', async () => {
  const made = await quick()
  await company(made, '121215434')
  assert.deepEqual(made.api.raw, [
    'ja_kodas=121215434&select(pavadinimas,ireg_data,isreg_data,tipo_aprasymas,tipas_iki,anul_tipas,' +
      'pvm_kodas_pref,pvm_kodas,pvm_iregistruota,pvm_isregistruota,ekonomine_veikla.kodas,' +
      'ekonomine_veikla.pavadinimas_lt,veiklos_pradzia,veiklos_pabaiga,veikla_anuliuota,pagrindine,' +
      'grup_aprasymas,grupe_nuo,grupe_iki,grupe_anul)&limit(1000)',
    'ja_kodas=%22121215434%22&select(ja_pavadinimas,nepriemoka,pradelsta_nepriemoka,' +
      'atideta_nepriemoka,atideta_pradelsta,atnaujinta)&limit(10)',
    'mm_kodas.ja_kodas=121215434&select(pavadinimas,metai,menuo,suma)&limit(100)',
  ])
  assert.deepEqual(
    made.api.seen.map((q) => q.slice(0, q.indexOf('?'))),
    ['mm_registras/MokesciuMoketojas', 'ja_nepriemokos/NepriemokosSuma', 'ja_mokesciai/Moketojas'],
  )
  assert.equal(made.api.asked('sort('), 0, 'the API was asked to sort')
})

// One answer holds a thousand rows; past them the API's own order decides which are cut, so the entry could not be
// told whole: an error, never an entry missing its current activities.
test('a register entry past one answer is an error, not a partial entry', async () => {
  const answer = await (await quick()).client.call('vmi_company', { code: OVERSIZED })
  assert.equal(answer.isError, true, answer.text.slice(0, 200))
  assert.match(answer.text, /more rows/)
})

test('a company call refused halfway is an error, not a partial company', async () => {
  const { client, api } = await quick()
  api.refusingFrom = 2
  const answer = await client.call('vmi_company', { code: '304259462' })
  assert.equal(answer.isError, true, answer.text)
  assert.match(answer.text, /HTTP 429, asked once/)
  assert.equal(api.seen.length, 2, 'asked on past the refusal')
})

test('bad arguments are refused before the API is asked', async () => {
  const { client, api } = await quick()
  for (const args of [
    { code: '12121543a' },
    { code: '12121543' },
    { code: '1212154340' },
    { code: '' },
    {},
    { code: 12121543.4 },
    { code: true },
    { code: '012121543' },
    { code: ' 121215434' },
  ]) {
    const answer = await client.call('vmi_company', args)
    assert.equal(answer.isError, true, `${JSON.stringify(args)} answered ${answer.text}`)
    assert.equal(answer.text, "code must be a legal entity's 9-digit code, such as 121215434")
  }
  assert.equal(api.seen.length, 0)
})
