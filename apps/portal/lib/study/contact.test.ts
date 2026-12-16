import { expect, test } from 'vitest'
import { studyContact } from './contact'

const protocol = (items: any[]) => ({ studyUiConfig: { footer: { columns: [{ title: 'x', items }] } } }) as any

test('the study team address comes from the first mailto link in the study footer', () => {
  expect(studyContact(protocol([{ text: 'About', href: '/about' }, { text: 'Team', href: 'mailto:paprka@manchester.ac.uk' }])))
    .toBe('paprka@manchester.ac.uk')
})

test.each([[protocol([])], [{}], [undefined], [protocol([{ href: 'mailto:' }])], [protocol([{ href: 'mailto:not-an-address' }])]])(
  'no usable address -> undefined (the notice falls back to RADAR-base)', (p) => {
    expect(studyContact(p)).toBeUndefined()
  })
