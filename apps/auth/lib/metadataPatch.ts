/**
 * JSON Patch operations that change one value inside a Kratos identity's metadata_admin
 * without rewriting the rest, so concurrent writes to different values (two tasks saved at
 * once) don't overwrite each other.
 *
 * JSON Patch can't "add" below a parent that doesn't exist, so when parents are missing the
 * patch adds them from the nearest existing one, guarded by a "test" that it hasn't changed
 * since it was read: if another write got there first, Kratos refuses the patch and the
 * caller reads again and retries.
 *
 * Kept free of imports so it can be tested with plain `node --test`.
 */

export type PatchOperation =
  | { op: 'add', path: string, value: unknown }
  | { op: 'test', path: string, value: unknown }

/** RFC 6901 pointer from path segments, e.g. ["study", "a/b"] -> "/study/a~1b". */
export function pointer(segments: string[]): string {
  return segments.map((s) => '/' + s.replace(/~/g, '~0').replace(/\//g, '~1')).join('')
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  value != null && typeof value === 'object' && !Array.isArray(value)

/**
 * The patch that sets metadata_admin[...path] = value, given metadata_admin as last read.
 * `path` is relative to metadata_admin and must not be empty.
 */
export function setInMetadataAdmin(metadataAdmin: unknown, path: string[], value: unknown): PatchOperation[] {
  if (path.length === 0) throw new Error('path must not be empty')
  const root = ['metadata_admin']
  if (!isObject(metadataAdmin)) {
    // Nothing stored yet (only on an identity's very first write)
    return [{ op: 'add', path: pointer(root), value: nest(path, value) }]
  }

  // Walk down to the deepest object that already exists on the way to the value's parent
  let node: Record<string, unknown> = metadataAdmin
  let depth = 0
  while (depth < path.length - 1 && isObject(node[path[depth]])) {
    node = node[path[depth]] as Record<string, unknown>
    depth++
  }
  if (depth === path.length - 1) {
    // The parent exists: change only this value
    return [{ op: 'add', path: pointer([...root, ...path]), value }]
  }
  return [
    { op: 'test', path: pointer([...root, ...path.slice(0, depth)]), value: node },
    { op: 'add', path: pointer([...root, ...path.slice(0, depth + 1)]), value: nest(path.slice(depth + 1), value) },
  ]
}

/** {a: {b: value}} from ["a", "b"]; the value itself for []. */
function nest(path: string[], value: unknown): unknown {
  return path.reduceRight<unknown>((inner, key) => ({ [key]: inner }), value)
}
