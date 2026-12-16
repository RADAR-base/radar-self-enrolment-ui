import type { StudyProtocol } from './protocol'

/** The study team's email: the first mailto link in the study's footer, if it is an address. */
export function studyContact(protocol: Partial<StudyProtocol> | undefined): string | undefined {
  for (const column of protocol?.studyUiConfig?.footer?.columns ?? []) {
    for (const item of column.items ?? []) {
      const address = item?.href?.startsWith('mailto:') ? item.href.slice('mailto:'.length).split('?')[0] : ''
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return address
    }
  }
  return undefined
}
