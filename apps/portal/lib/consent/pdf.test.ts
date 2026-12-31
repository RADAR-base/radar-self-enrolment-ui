// Run with `npm test` (Node's built-in test runner; Node >= 22.18 runs .ts directly).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PDFDocument } from 'pdf-lib'
import { consentRecord, consentSections, genericConsentPdf, plainText } from './pdf.ts'

const consent = {
  title: 'Consent',
  requiredItems: [
    { fieldType: 'yesno' as const, id: 'read', label: 'I have read the **information sheet**' },
    { fieldType: 'yesno' as const, id: 'voluntary', label: 'I understand taking part is voluntary' },
  ],
  optionalItems: [{ fieldType: 'yesno' as const, id: 'contact', label: 'You may contact me about [future studies](https://x)' }],
}

// 1x1 transparent PNG
const SIGNATURE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='

test('accepts stored consent bare or wrapped', () => {
  assert.deepEqual(consentRecord({ consent: { read: true } }), { read: true })
  assert.deepEqual(consentRecord({ read: true }), { read: true })
  assert.deepEqual(consentRecord(null), {})
})

test('plain text drops markdown and line breaks', () => {
  assert.equal(plainText('I have read the **sheet**\nand [this](https://x)<br />too'), 'I have read the sheet and this too')
})

test("answers come from the study's own items, in order", () => {
  const { required, optional, other } = consentSections(consent, { read: true, voluntary: true, contact: false, old_item: true, first_name: 'Ada' })
  assert.deepEqual(required, [
    { label: 'I have read the information sheet', answer: 'Yes' },
    { label: 'I understand taking part is voluntary', answer: 'Yes' },
  ])
  assert.deepEqual(optional, [{ label: 'You may contact me about future studies', answer: 'No' }])
  // An answer to an item since removed from the study is kept, but not the signer's details
  assert.deepEqual(other, [{ label: 'old_item', answer: 'Yes' }])
  assert.equal(consentSections(consent, {}).required[0].answer, 'Not answered')
  // Items written with only a description are labelled by it
  const described = consentSections({ requiredItems: [{ fieldType: 'yesno', id: 'M-1', description: 'I agree to take part.\n' }] }, { 'M-1': true })
  assert.deepEqual(described.required, [{ label: 'I agree to take part.', answer: 'Yes' }])
})

test('a record with the wording at signing uses it, not the current study', () => {
  const record = {
    read: true,
    contact: false,
    items: [
      { id: 'read', text: 'I read the old sheet', required: true, answer: true },
      { id: 'contact', text: 'Old contact wording', required: false, answer: false },
    ],
  }
  const { required, optional, other } = consentSections(consent, record)
  assert.deepEqual(required, [{ label: 'I read the old sheet', answer: 'Yes' }])
  assert.deepEqual(optional, [{ label: 'Old contact wording', answer: 'No' }])
  assert.deepEqual(other, [])
})

test('builds a PDF, even with text the standard fonts cannot draw', async () => {
  const many = { ...consent, requiredItems: Array.from({ length: 40 }, (_, i) => ({ fieldType: 'yesno' as const, id: `i${i}`, label: `Item ${i} 同意 ✓ — a long label that has to wrap onto another line because it does not fit` })) }
  const bytes = await genericConsentPdf({
    studyName: 'Étude 研究',
    consent: many,
    data: { consent: { i0: true, first_name: 'Zoë', last_name: 'Ng', date: '30 Dec 2026', signature: SIGNATURE } },
  })
  const doc = await PDFDocument.load(bytes)
  assert.ok(doc.getPageCount() >= 2, 'long consent forms run onto further pages')
  assert.equal(doc.getTitle(), 'Étude 研究: consent')
})

test('builds a PDF without a signature or a consent definition', async () => {
  const doc = await PDFDocument.load(await genericConsentPdf({ studyName: 'S', consent: undefined, data: {} }))
  assert.equal(doc.getPageCount(), 1)
})
