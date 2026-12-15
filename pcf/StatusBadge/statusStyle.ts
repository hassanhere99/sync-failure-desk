// Values come from docs/dataverse-table.md. Ignored and unknown values keep the neutral base style.
const STYLES: Record<number, string> = {
  100000000: 'open',
  100000001: 'in_progress',
  100000002: 'retry_queued',
  100000003: 'resolved',
}

export function styleFor(value: number | null | undefined): string | null {
  if (value === null || value === undefined) return null
  return STYLES[value] ?? null
}
