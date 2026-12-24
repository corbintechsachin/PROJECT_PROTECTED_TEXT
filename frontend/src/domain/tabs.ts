export type NoteTab = { text: string, title?: string }
export const titleLimit = 80

export function tabName(tab: NoteTab, index: number) {
  if (tab.title) return tab.title
  const line = tab.text.trimStart().split('\n', 1)[0].trimEnd()
  if (!line) return 'Tab ' + (index + 1)
  const preview = Array.from(line.slice(0, 41)).slice(0, 20).join('')
  return preview + (preview.length < line.length ? '…' : '')
}

// Keep the original string array inside the ciphertext. Titles are optional so
// older notes and backups still read correctly, with no overhead for unnamed tabs.
export function encodeTabs(tabs: NoteTab[]) {
  return {
    tabs: tabs.map(tab => tab.text),
    titles: tabs.some(tab => tab.title) ? tabs.map(tab => tab.title || '') : undefined,
  }
}

export function decodeTabs(texts: string[], titles?: unknown): NoteTab[] {
  if (titles === undefined) return texts.map(text => ({ text }))
  if (!Array.isArray(titles) || titles.length !== texts.length ||
      !titles.every(value => typeof value === 'string' && value.length <= titleLimit && !/[\r\n]/.test(value))) {
    throw new Error('Invalid tab names')
  }
  return texts.map((text, i) => titles[i] ? { text, title: titles[i] } : { text })
}

export function exportText(tabs: NoteTab[]) {
  return tabs.map(({ text, title }) => title ? title + '\n\n' + text : text).join('\n\n-----------\n\n')
}
