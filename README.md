# vmi-mcp

[![ci](https://github.com/lietuva-mcp/vmi/actions/workflows/ci.yml/badge.svg)](https://github.com/lietuva-mcp/vmi/actions/workflows/ci.yml)

Lithuania's State Tax Inspectorate (Valstybinė mokesčių inspekcija, VMI) for Claude and any MCP client. Ask "does
the company with code 121215434 owe any taxes?" or "how much tax did it pay last year?", and it reads VMI's open data
on get.data.gov.lt. Give it your company's own EDS web-service account and "upload October's GPM313" puts the
declaration in your EDS, ready for you to confirm.

Zero dependencies: Node's own `fetch`, and nothing else.

**Lietuviškai:** VMI atviri duomenys apie įmonę: mokesčių mokėtojo registro įrašas su PVM kodu ir veiklomis, dabartinė mokestinė nepriemoka ir kiekvienais metais sumokėti mokesčiai. Kaip įsidiegti: [lietuva.dev/lt/mcp/vmi](https://lietuva.dev/lt/mcp/vmi).

---

## What it can do

| Tool | What it answers |
| --- | --- |
| `vmi_company` | One legal entity by its 9-digit code, in three parts: its entry in VMI's taxpayer register (taxpayer types, registration dates, VAT code and its dates, the economic activities it carries on with the main one marked, the taxpayer groups it belongs to); the tax arrears VMI lists it with (total, overdue, deferred, and the deferred part overdue, as of the day VMI last updated it, or none); and the taxes it paid into VMI's accounts each year. |
| `vmi_eds_upload_gpm313` | With your account: the month's GPM313 (monthly income tax declaration) built from the payouts and tax you give and uploaded to EDS; answers the file id, VMI's message and every field sent. |
| `vmi_eds_upload_fr0608` | With your account: the month's FR0608 (VAT return of a company not registered for VAT), the same way. |
| `vmi_eds_upload_fr0600` | With your account: the month's FR0600 (VAT return), the same way. |
| `vmi_eds_status` | With your account: an uploaded file's state (confirmed or not, removed) and, once confirmed, its declaration's (submitted, accepted, rejected), as VMI answers them. |

The answer is Markdown: a heading with the entity's name and code, a `###` part each, and a last line naming the
datasets it read and their licence. Types, activities and groups are in Lithuanian, as VMI writes them; amounts are in
euros.

What it does not do: find a company by its name (the Register of Legal Entities does, for example with
[@lietuva-mcp/jar](https://github.com/lietuva-mcp/jar)'s `jar_search`), break taxes paid down by tax (VMI publishes one
total a year), file other forms, or confirm, sign or pay anything: a person does that in EDS and the bank.

---

## Install it

You need Node.js 22 or newer (`node --version`; get it from [nodejs.org](https://nodejs.org)).

**Claude Code**

```sh
claude mcp add vmi -- npx -y @lietuva-mcp/vmi
```

**Claude Desktop**: Settings → Developer → Edit Config, and add:

```json
{
  "mcpServers": {
    "vmi": { "command": "npx", "args": ["-y", "@lietuva-mcp/vmi"] }
  }
}
```

Any other MCP client: run `npx -y @lietuva-mcp/vmi` as a stdio server.

---

## Your own company account

`vmi_eds_upload_gpm313`, `vmi_eds_upload_fr0608`, `vmi_eds_upload_fr0600` and `vmi_eds_status` use EDS's web service
(žiniatinklio paslauga), the interface VMI offers accounting programs:
[VMI's page on it](https://deklaravimas.vmi.lt/lt/Apie_formu_teikima/Apie_formu_teikima_1/Ziniatinklio_paslauga.aspx),
[its WSDL](https://deklaravimas.vmi.lt/EDSWebServiceUploadFile/EDSWebServiceUploadFile.asmx?WSDL), and the
specification that page links, "Deklaracijų teikimas žiniatinklio paslauga", version 2.01. They work once the server is
started with the web-service user name and password and the company's code; until then each answers these steps, and
sends VMI nothing:

1. Sign in to [EDS](https://deklaravimas.vmi.lt) and act for the company. VMI offers the web service to legal
   entities' representatives only.
2. Nustatymai → Mano duomenys: mark that you will use the web service ("web service") and create a user name and a
   password for it (at most 25 characters).
3. Start the server with all three:

```sh
claude mcp add vmi -e VMI_EDS_USER=<user name> -e VMI_EDS_PASSWORD=<password> -e VMI_EDS_COMPANY_CODE=<company code> -- npx -y @lietuva-mcp/vmi
```

`VMI_EDS_COMPANY_CODE` is the 9-digit code of the company the declarations are for: every form names it, and the
upload sends it as `PersonCode`, which the specification describes as "Mokesčių mokėtojo, už kurį teikiama deklaracija,
kodas".

What to know:

- **It uploads; a person files.** An upload is an unconfirmed file in EDS, not a declaration. It is filed only when a
  person who may file for the company signs in to EDS within 3 days, opens Deklaravimas → Patvirtinti užpildytą formą
  and confirms it. VMI deletes a file not confirmed in time, and it then counts as never filed. VMI's answer to the
  upload names the last day.
- **Each form is built from VMI's own template.** GPM313 version 01 (FormDefId `{EB03E9EF-39B0-457F-8264-79E86F053009}`,
  template `GPM313_MXFD_15.zip` of 2026-01-05 from [VMI's forms](https://www.vmi.lt/evmi/formos)), FR0608 version 03
  (`{80A44ED9-A3F3-4D29-9F7A-CC8950308AA2}`) and FR0600 version 03 (`{0AC6FE8F-6B47-4A22-81C5-8D790D3212B1}`), both
  from VMI's notice [Formų FR0608 ir FR0600 naujos versijos nuo 2026 m. sausio 1 d.](https://www.vmi.lt/evmi/mokesciu-naujienos/-/asset_publisher/Ayr4qj31Q5pu/content/form-c5-b3-fr0608-ir-fr0600-naujos-versijos-nuo-2026-m.-sausio-1-d.)
  and for periods from 2026-01-01. Every field the template defines is in the file, in its order; amounts are written
  as the fields take them (whole euros in FR0608 and FR0600, euros and cents with a comma in GPM313); the fields a
  form's own script works out (FR0608's 11, 12, 12A, 13, 14, 15, 20 and 21, FR0600's 36) are worked out here the same
  way, VAT rounded half away from zero; the address, contact and fill date are left empty, as the scripts require. The
  tests hold each file to the template's field list, in `fixtures/eds/templates/`.
- **One wrong password stops it.** VMI blocks the user for 30 minutes after five wrong passwords, so after one refused
  sign-in (codes 101 to 105, 603 to 607 and 609) the server sends nothing more until it is restarted.
- **Keep the user name and password private.** Put them in your MCP client's environment, never in a repository or a
  shared config. The password is never repeated in an answer or an error.
- **VMI takes 200 files a day** from one web-service user.
- **The person who confirmed a file is named, not identified.** `vmi_eds_status` gives their name as VMI does, never
  their personal code, which VMI also answers.

### Not yet tried against VMI

EDS was down for maintenance when this was built (2026-11-29, until 2026-11-30), so no call has reached the real web
service yet. The fake VMI the tests run against answers as the WSDL and the specification describe; its answers in
`fixtures/eds/` are hand-made, not recorded. Until the first live calls, these are unconfirmed:

1. That the service answers SOAP 1.2 with the operation in the content type's `action` (the WSDL offers 1.1 and 1.2).
2. That `File` as base64 of the FFData in UTF-8 is read as it is meant (the specification says base64; it does not
   name the encoding underneath).
3. That `PersonCode` is the company code, and the form of `ErrorCode`: the specification's codes are such as
   `103_AUTHENTICATION_FAIL_BAD_PASSWORD`; they are matched here by their first three digits.
4. That EDS takes the FFData as written here: `B_FormNr` and `B_FormVerNr` empty (as files saved by VMI's eFormFiller
   have them), FR0600's fields 8 and 9 as their option's number from 1 with their two ticks as 1 and 0.
5. That `CheckFileState` answers the states the specification lists (file 10, 20, 30, 40; declaration 9, 10, 21, 22,
   41, 100 to 103, 115; current 10, 11, 20), and a file's state before anyone confirms it.
6. That the window is 3 days for these forms: VMI's page says 3, the specification says each form sets its own.

The GPM313 template lists the years 2021 to 2026; a 2027 declaration needs VMI's next template.

---

## How it treats the API

- **It says who it is.** Every request carries `lietuva-mcp-vmi/<version> (+https://github.com/lietuva-mcp/vmi)` as
  its user agent.
- **It is paced.** At most one request every 250 ms, the first at once; at 100 ms the API answered 429. A call whose
  turn is more than five seconds off is refused, not queued. One `vmi_company` is three requests, one per dataset.
- **It takes no for an answer.** The API fails a request with 500, 502 or 504 now and then by itself, so that one
  request is sent once more, in its turn, and no more. A refusal (429, 503, anything else) is reported and never
  retried. A redirect is not followed.
- **It sorts for itself.** Years and activities are ordered here, not by the API.
- **It keeps nothing.** Every answer is asked for afresh.

Hosting it for other people? Set `LIETUVA_MCP_OPERATOR` to your name, such as `example.com`, and the user agent says
`operated by example.com`, so the API knows whose many requests come from your address.

---

## The data

| Part | Dataset | Licence |
| --- | --- | --- |
| Taxpayer register | [Mokesčių mokėtojų registre fiksuoti juridinių asmenų duomenys](https://data.gov.lt/datasets/607/) (`datasets/gov/vmi/mm_registras`), updated daily | CC BY 4.0 |
| activity names in it | [Ekonominės veiklos rūšių klasifikatorius (EVRK 2 red.)](https://data.gov.lt/datasets/1927/) (`datasets/gov/lsd/cl/evrk`), Valstybės duomenų agentūra | CC BY 4.0 |
| Tax arrears | [Juridinių asmenų mokestinė nepriemoka](https://data.gov.lt/datasets/1202/) (`datasets/gov/vmi/ja_nepriemokos`), updated daily | CC BY 4.0 |
| Taxes paid | [Juridinių asmenų sumokėti mokesčiai](https://data.gov.lt/datasets/673/) (`datasets/gov/vmi/ja_mokesciai`), updated monthly | CC BY 4.0 |

Where the licences come from: data.gov.lt answers scripts with 403, and the API itself publishes no licence, so they
were read on 2026-11-28 from the EU's data portal, which harvests data.gov.lt's catalogue and lists each dataset's
licence there:
[607](https://data.europa.eu/data/datasets/https-data-gov-lt-datasets-607-),
[1202](https://data.europa.eu/data/datasets/https-data-gov-lt-datasets-1202-~~1),
[673](https://data.europa.eu/data/datasets/https-data-gov-lt-datasets-673-),
[1927](https://data.europa.eu/data/datasets/https-data-gov-lt-datasets-1927-~~1). Every answer ends with its
attribution, each dataset in the order of its parts: `_Source: Valstybinė mokesčių inspekcija, Mokesčių mokėtojų
registras (open data, data.gov.lt/datasets/607), …, CC BY 4.0, read <date>._` Pass it on with what you use.

What to know about it:

- **Arrears are VMI's statistics, not a certificate of debt.** VMI says so in the dataset's description; enforcement
  orders are left out. "As of" is the day VMI last updated the entity's entry. An entity VMI does not list owes
  nothing by this dataset, and its Tax arrears part says so.
- **The taxpayer register drops entities long gone.** One deregistered years ago can be missing from it and still be
  listed with arrears (3 of 8 sampled debtors, 2026-11-28); its Taxpayer register part then says the register no
  longer holds it. A code that no dataset holds is an error.
- **Some activities have no code.** Activities begun since 2025, when EVRK 2.1 came in, are often linked to no EVRK 2
  class in the open data (about a third of current ones, 2026-11-28); they are answered with — for their code and
  name, not left out.
- **Taxes paid is one total a year.** The current year runs from January to its through month.
- **The API is slow at times.** Asked about a company for the first time, each dataset took from a fraction of a
  second to some fifteen seconds (2026-11-28), so one `vmi_company` can take half a minute. A request unanswered
  after twenty seconds is given up on and said to be.

---

## Develop

```sh
pnpm install
pnpm test        # node --test, against a fake of the API on 127.0.0.1 serving answers saved from it
pnpm typecheck
pnpm lint
pnpm build       # dist/main.js, the published bundle
```

Contributing needs Node 24, which runs the TypeScript sources directly. The API's answers the tests serve are in
`fixtures/`, saved from get.data.gov.lt on 2026-11-28; EDS's in `fixtures/eds/` are hand-made from its WSDL and
specification, and `fixtures/eds/templates/` lists each form's fields as VMI's MXFD template defines them.

Not affiliated with Valstybinė mokesčių inspekcija.

## License

The code is MIT. The data it reads is CC BY 4.0, Valstybinė mokesčių inspekcija's (and Valstybės duomenų agentūra's
for the activity classifier).
