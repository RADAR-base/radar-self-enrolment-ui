/** Markdown, HTML tags and line breaks reduced to plain text. Kept free of imports for `node --test`. */
export function plainText(text: string): string {
  return text
    .replace(/<[^>]*>/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|\*|_|`)/g, '')
    .replace(/^#+\s*/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** What an item says, for people: its label, else its title or description, else its ID. */
export function itemText(item: { id: string, label?: string, title?: string, description?: string }): string {
  return plainText(item.label || item.title || item.description || item.id)
}
