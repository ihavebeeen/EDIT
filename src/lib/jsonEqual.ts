/**
 * Compare immutable JSON state while skipping shared branches. Drafts contain
 * only JSON data; undefined object properties are equivalent to omission, as
 * in JSON.stringify. This avoids serializing every unchanged slide on input.
 */
export function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null)
    return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!sameJson(a[i], b[i])) return false;
    return true;
  }
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  for (const k of Object.keys(x)) if (!sameJson(x[k], y[k])) return false;
  for (const k of Object.keys(y)) if (y[k] !== undefined && !Object.prototype.hasOwnProperty.call(x, k)) return false;
  return true;
}
