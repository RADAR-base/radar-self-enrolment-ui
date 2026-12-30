/**
 * A participant's signed consent as a PDF, built from their study's own consent questions:
 * each item with their answer, then their name, the date and their signature.
 */
import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from 'pdf-lib'
import type { EnrolmentConsent } from '@/lib/study/protocol'
import { itemText, plainText } from './text.ts'

export { plainText }

/** An item as the participant saw it when they signed. */
export interface ConsentItemRecord {
  id: string
  text: string
  required: boolean
  answer: boolean
}

/**
 * What the participant submitted on the consent step: item ids to answers, plus who signed and
 * when. Records from joining keep each item's wording at signing in `items`; older ones don't.
 */
export interface ConsentRecord {
  first_name?: string
  last_name?: string
  date?: string
  signature?: string
  items?: ConsentItemRecord[]
  [itemId: string]: unknown
}

export interface ConsentAnswer {
  label: string
  answer: string
}

const SIGNER_FIELDS = new Set(['first_name', 'last_name', 'date', 'signature', 'consentedAt', 'version', 'items'])

/** Stored consent comes either bare or wrapped in {consent: ...}. */
export function consentRecord(data: unknown): ConsentRecord {
  const value = (data as { consent?: unknown } | null)?.consent ?? data
  return value && typeof value === 'object' ? (value as ConsentRecord) : {}
}

function answerText(value: unknown): string {
  if (value === true || value === 'true' || value === 'yes') return 'Yes'
  if (value === false || value === 'false' || value === 'no') return 'No'
  return 'Not answered'
}

const isItemRecord = (item: unknown): item is ConsentItemRecord =>
  item != null && typeof item === 'object' && typeof (item as ConsentItemRecord).id === 'string' &&
  typeof (item as ConsentItemRecord).text === 'string'

/**
 * The answers grouped as the participant saw them. A record with the wording at signing uses
 * it, so later changes to the study's consent don't change an old PDF. Otherwise the wording
 * comes from the study's current consent, and answers to items no longer in it are kept under
 * `other`, labelled by their id.
 */
export function consentSections(consent: EnrolmentConsent | undefined, record: ConsentRecord) {
  if (Array.isArray(record.items) && record.items.length > 0 && record.items.every(isItemRecord)) {
    const answer = (item: ConsentItemRecord): ConsentAnswer => ({ label: item.text, answer: answerText(item.answer) })
    return {
      required: record.items.filter((item) => item.required).map(answer),
      optional: record.items.filter((item) => !item.required).map(answer),
      other: [] as ConsentAnswer[],
    }
  }
  const known = new Set<string>()
  const answers = (items: { id: string, label?: string, title?: string, description?: string }[] | undefined): ConsentAnswer[] =>
    (items ?? []).map((item) => {
      known.add(item.id)
      return { label: itemText(item), answer: answerText(record[item.id]) }
    })
  const required = answers(consent?.requiredItems)
  const optional = answers(consent?.optionalItems)
  const other = Object.entries(record)
    .filter(([id, value]) => !known.has(id) && !SIGNER_FIELDS.has(id) && typeof value === 'boolean')
    .map(([id, value]) => ({ label: id, answer: answerText(value) }))
  return { required, optional, other }
}

// --- Layout ---------------------------------------------------------------------------------

const PAGE = { width: 595.28, height: 841.89 } // A4
const MARGIN = 56
const CONTENT_WIDTH = PAGE.width - 2 * MARGIN
const ANSWER_WIDTH = 90
const INK = rgb(0.1, 0.1, 0.1)
const MUTED = rgb(0.42, 0.42, 0.42)
const RULE = rgb(0.85, 0.85, 0.85)

/** Standard PDF fonts only cover Latin-1-ish text; anything else is replaced so drawing never throws. */
function encodable(font: PDFFont, text: string): string {
  let out = ''
  for (const ch of text) {
    try {
      font.encodeText(ch)
      out += ch
    } catch {
      out += '?'
    }
  }
  return out
}

function wrap(font: PDFFont, text: string, size: number, width: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of encodable(font, text).split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (font.widthOfTextAtSize(next, size) <= width || !line) {
      line = next
    } else {
      lines.push(line)
      line = word
    }
  }
  if (line) lines.push(line)
  return lines
}

class Writer {
  private page!: PDFPage
  private y = 0
  private doc: PDFDocument
  private regular: PDFFont
  private bold: PDFFont

  constructor(doc: PDFDocument, regular: PDFFont, bold: PDFFont) {
    this.doc = doc
    this.regular = regular
    this.bold = bold
    this.newPage()
  }

  private newPage() {
    this.page = this.doc.addPage([PAGE.width, PAGE.height])
    this.y = PAGE.height - MARGIN
  }

  /** Starts a new page unless `height` more points fit on this one. */
  ensure(height: number) {
    if (this.y - height < MARGIN + 24) this.newPage()
  }

  gap(points: number) {
    this.y -= points
  }

  text(text: string, { size = 11, bold = false, color = INK, width = CONTENT_WIDTH } = {}) {
    const font = bold ? this.bold : this.regular
    const lineHeight = size * 1.35
    for (const line of wrap(font, text, size, width)) {
      this.ensure(lineHeight)
      this.y -= lineHeight
      this.page.drawText(line, { x: MARGIN, y: this.y + size * 0.3, size, font, color })
    }
  }

  rule() {
    this.ensure(12)
    this.y -= 6
    this.page.drawLine({ start: { x: MARGIN, y: this.y }, end: { x: PAGE.width - MARGIN, y: this.y }, thickness: 0.5, color: RULE })
    this.y -= 6
  }

  /** An item's label on the left, wrapped, with the answer on the right of its first line. */
  answer({ label, answer }: ConsentAnswer) {
    const size = 10.5
    const lineHeight = size * 1.4
    const lines = wrap(this.regular, label, size, CONTENT_WIDTH - ANSWER_WIDTH - 12)
    this.ensure(lines.length * lineHeight + 10)
    const top = this.y
    lines.forEach((line, i) => {
      this.page.drawText(line, { x: MARGIN, y: top - (i + 1) * lineHeight + size * 0.3, size, font: this.regular, color: INK })
    })
    const answerWidth = this.bold.widthOfTextAtSize(answer, size)
    this.page.drawText(answer, {
      x: PAGE.width - MARGIN - answerWidth,
      y: top - lineHeight + size * 0.3,
      size,
      font: this.bold,
      color: answer === 'Yes' ? INK : MUTED,
    })
    this.y = top - lines.length * lineHeight
    this.rule()
  }

  async signature(dataUrl: string | undefined) {
    const match = /^data:image\/(png|jpe?g);base64,(.+)$/.exec(dataUrl ?? '')
    if (!match) {
      this.text('No signature recorded', { color: MUTED })
      return
    }
    const bytes = Buffer.from(match[2], 'base64')
    const image = match[1] === 'png' ? await this.doc.embedPng(bytes) : await this.doc.embedJpg(bytes)
    const scale = Math.min(1, 240 / image.width, 90 / image.height)
    const width = image.width * scale
    const height = image.height * scale
    this.ensure(height + 8)
    this.y -= height + 4
    this.page.drawImage(image, { x: MARGIN, y: this.y, width, height })
    this.y -= 4
    this.page.drawLine({ start: { x: MARGIN, y: this.y }, end: { x: MARGIN + 240, y: this.y }, thickness: 0.5, color: MUTED })
  }

  footer(studyName: string) {
    const pages = this.doc.getPages()
    pages.forEach((page, i) => {
      const label = encodable(this.regular, `${studyName} · consent · page ${i + 1} of ${pages.length}`)
      page.drawText(label, { x: MARGIN, y: MARGIN / 2, size: 8, font: this.regular, color: MUTED })
    })
  }
}

export async function genericConsentPdf({ studyName, consent, data }: {
  studyName: string
  consent: EnrolmentConsent | undefined
  data: unknown
}): Promise<Uint8Array> {
  const record = consentRecord(data)
  const { required, optional, other } = consentSections(consent, record)

  const doc = await PDFDocument.create()
  doc.setTitle(`${studyName}: consent`)
  doc.setCreator('RADAR self-enrolment')
  const write = new Writer(doc, await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold))

  write.text(plainText(consent?.title || 'Consent'), { size: 18, bold: true })
  write.gap(2)
  write.text(studyName, { color: MUTED })
  write.gap(14)

  const section = (title: string, answers: ConsentAnswer[], note?: string) => {
    if (answers.length === 0) return
    write.text(title, { size: 12.5, bold: true })
    if (note) write.text(note, { size: 9.5, color: MUTED })
    write.rule()
    answers.forEach((a) => write.answer(a))
    write.gap(14)
  }
  section(optional.length ? 'Required items' : 'Consent items', required)
  section('Optional items', optional, 'Taking part did not depend on agreeing to these.')
  section('Other answers', other, 'Items that are no longer in the study’s consent form.')

  write.text('Signed by', { size: 12.5, bold: true })
  write.rule()
  const name = [record.first_name, record.last_name].filter(Boolean).join(' ')
  write.text(`Name: ${name || 'Not recorded'}`)
  write.text(`Date: ${record.date || 'Not recorded'}`)
  write.gap(8)
  await write.signature(record.signature)

  write.footer(studyName)
  return doc.save()
}
