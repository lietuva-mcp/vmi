/**
 * SOAP 1.2 as VMI's EDS web service (EDSWebServiceUploadFile.asmx) speaks it, per its WSDL: one envelope per call,
 * document/literal, every part an element of the service's namespace, the user name and password among the parts
 * rather than in a header. Answers are read for the few elements each call returns, never parsed as a whole.
 */

const SOAP_12 = 'http://www.w3.org/2003/05/soap-envelope'

/** The service's namespace, which every operation, part and answer element is in. */
const NAMESPACE = 'http://vmi.lt/EDSUploadFile.wsdl'

/** The content type of an operation's call, its action named as the WSDL's soapAction. */
export function contentType(operation: string): string {
  return `application/soap+xml; charset=utf-8; action="${NAMESPACE}/${operation}"`
}

/** Text as XML may carry it: the five characters that would end it or open markup, escaped. */
export function escaped(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

/** Escaped XML text read back: the five entities, and the numeric references a .NET service may use. */
function unescaped(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    )
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&')
}

/** One part of an operation, in the order the WSDL's sequence has them. */
export function part(name: string, value: string): string {
  return `<${name}>${escaped(value)}</${name}>`
}

/** One operation's envelope: the operation's element, in the service's namespace, with its parts. */
export function envelope(operation: string, parts: string): string {
  return (
    '<?xml version="1.0" encoding="utf-8"?>' +
    `<soap12:Envelope xmlns:soap12="${SOAP_12}"><soap12:Body>` +
    `<${operation} xmlns="${NAMESPACE}">${parts}</${operation}>` +
    '</soap12:Body></soap12:Envelope>'
  )
}

/** The text of every element named name, with or without a prefix or attributes, in the order the answer has them. */
function texts(xml: string, name: string): string[] {
  const pattern = new RegExp(
    `<(?:[\\w.-]+:)?${name}(?:\\s[^>]*)?>([^<]*)</(?:[\\w.-]+:)?${name}>`,
    'g',
  )
  return [...xml.matchAll(pattern)].map((match) => unescaped(match[1] ?? ''))
}

/** The first element named name's text; '' where the answer leaves it out or empty, as .NET does an empty string. */
export function text(xml: string, name: string): string {
  return texts(xml, name)[0] ?? ''
}

/** The reason of the SOAP fault an answer carries, or null for an answer that is none. */
export function faultOf(xml: string): string | null {
  if (!/<(?:[\w.-]+:)?Fault[\s>]/.test(xml)) return null
  const reason = text(xml, 'Text') || text(xml, 'faultstring')
  return reason.replace(/\s+/g, ' ').trim()
}

/** Whether an answer is an envelope at all, rather than an outage page or a proxy's. */
export function isEnvelope(xml: string): boolean {
  return /^(?:<\?xml[^>]*\?>\s*)?<(?:[\w.-]+:)?Envelope[\s>]/.test(xml.trimStart())
}
