import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { OVERSIZED, UNKNOWN } from '#test/fake-api'
import { closeWorlds, quick, type World } from '#test/world'

afterEach(closeWorlds)

async function company(made: World, code: string): Promise<Record<string, unknown>> {
  const answer = await made.client.call('vmi_company', { code })
  assert.equal(answer.isError, false, answer.text)
  return answer.json
}

function part(got: Record<string, unknown>, name: string): Record<string, unknown> {
  return got[name] as Record<string, unknown>
}

const REGISTER =
  /^Valstybinė mokesčių inspekcija, Mokesčių mokėtojų registras .*datasets\/607.*CC BY 4\.0/
const ARREARS = /^Valstybinė mokesčių inspekcija, .*nepriemoka .*datasets\/1202.*CC BY 4\.0/
const TAXES = /^Valstybinė mokesčių inspekcija, .*sumokėti mokesčiai .*datasets\/673.*CC BY 4\.0/

// Telia Lietuva, AB, as the API answered on 2026-11-28: registered, no arrears, six years of taxes paid.
test('a company without arrears is its register entry, no arrears, and its taxes paid per year', async () => {
  const got = await company(await quick(), '121215434')
  assert.deepEqual(got, {
    code: '121215434',
    name: 'Telia Lietuva, AB',
    taxpayer_register: {
      entry: {
        types: ['Akcinės bendrovės'],
        registered: '1998-10-06',
        deregistered: '',
        vat_code: 'LT212154314',
        vat_registered: '1994-05-01',
        vat_deregistered: '',
        activities: [
          {
            code: '631000',
            name: 'Duomenų apdorojimo, interneto serverių paslaugų (prieglobos) ir susijusi veikla; interneto vartų paslaugų veikla',
            main: true,
            since: '2025-01-01',
          },
          {
            code: '611000',
            name: 'Laidinio ryšio paslaugų veikla',
            main: false,
            since: '2025-01-01',
          },
        ],
        groups: [],
      },
      source: part(got, 'taxpayer_register').source,
    },
    tax_arrears: { owed: null, source: part(got, 'tax_arrears').source },
    taxes_paid: {
      years: [
        { year: 2026, through_month: 10, amount: 94214248.09 },
        { year: 2025, through_month: 12, amount: 103667660.49 },
        { year: 2024, through_month: 12, amount: 91034271.52 },
        { year: 2023, through_month: 12, amount: 84668488.27 },
        { year: 2022, through_month: 12, amount: 67228122.31 },
        { year: 2021, through_month: 12, amount: 66955543.58 },
      ],
      source: part(got, 'taxes_paid').source,
    },
  })
})

test('each part names its dataset and its licence', async () => {
  const got = await company(await quick(), '121215434')
  assert.match(String(part(got, 'taxpayer_register').source), REGISTER)
  assert.match(String(part(got, 'taxpayer_register').source), /EVRK.*datasets\/1927.*CC BY 4\.0/)
  assert.match(String(part(got, 'tax_arrears').source), ARREARS)
  assert.match(String(part(got, 'taxes_paid').source), TAXES)
})

// UAB "Smagus šurmulys": part of its arrears deferred under an agreement, part of that overdue too.
test('a company in arrears answers what it owes, overdue and deferred, as of VMI last updating it', async () => {
  const got = await company(await quick(), '304259462')
  assert.deepEqual(part(got, 'tax_arrears').owed, {
    total: 4440.97,
    overdue: 2962.22,
    deferred: 2219.88,
    deferred_overdue: 741.13,
    as_of: '2026-11-25',
  })
  const entry = part(got, 'taxpayer_register').entry as Record<string, unknown>
  assert.equal(entry.vat_code, 'LT100010180416')
  assert.deepEqual(entry.types, ['Uždarosios akcinės bendrovės'])
})

// Its activity since 2025 is in the register, but the open data links it to no EVRK class.
test('an activity the open data links to no classifier is answered with no code, not left out', async () => {
  const got = await company(await quick(), '304259462')
  const entry = part(got, 'taxpayer_register').entry as Record<string, unknown>
  assert.deepEqual(entry.activities, [{ code: '', name: '', main: true, since: '2025-01-01' }])
})

// UAB "ARVASA" left the register of legal entities in 2015: VMI's register no longer holds it, its arrears list does.
test('an entity no longer in the taxpayer register still answers its arrears', async () => {
  const got = await company(await quick(), '122901824')
  assert.equal(got.name, 'Uždaroji akcinė bendrovė "ARVASA"', 'named as the arrears list names it')
  assert.equal(part(got, 'taxpayer_register').entry, null)
  assert.match(String(part(got, 'taxpayer_register').source), REGISTER)
  assert.deepEqual(part(got, 'tax_arrears').owed, {
    total: 20.03,
    overdue: 20.03,
    deferred: 0,
    deferred_overdue: 0,
    as_of: '2026-03-27',
  })
  assert.deepEqual(part(got, 'taxes_paid').years, [])
})

// Bariūnų ŽŪB: one current activity over five rows, in a VAT group since 2003, a land tax payer.
test("an entry is its current activities and groups once each, not the register's rows", async () => {
  const got = await company(await quick(), '157562515')
  assert.deepEqual(part(got, 'taxpayer_register').entry, {
    types: ['Žemės mokesčio mokėtojai'],
    registered: '1996-12-15',
    deregistered: '',
    vat_code: 'LT575625113',
    vat_registered: '1994-08-01',
    vat_deregistered: '',
    activities: [{ code: '015000', name: 'Mišrusis žemės ūkis', main: true, since: '2025-01-01' }],
    groups: [
      {
        name: 'Taikoma speciali PVM apmokestinamojo momento nustatymo tvarka',
        since: '2003-05-01',
      },
    ],
  })
  assert.deepEqual(part(got, 'taxes_paid').years, [
    { year: 2026, through_month: 10, amount: 310816.32 },
    { year: 2025, through_month: 12, amount: 617166.49 },
    { year: 2024, through_month: 12, amount: 578766.98 },
    { year: 2022, through_month: 12, amount: 605208.58 },
    { year: 2021, through_month: 12, amount: 413772.06 },
  ])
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
  assert.equal(answer.json.code, '121215434')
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
