import type { TestCase } from './types';

/** Minimal RFC 4180 parser: quoted fields, escaped quotes, commas and newlines inside quotes. */
export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export const MAX_CASES = 100;

export interface CsvImport {
  cases: TestCase[];
  vars: string[];
  rejected: number;
  error?: string;
}

const VAR_NAME = /^[a-zA-Z_][\w-]*$/;

/**
 * Columns named `expected`, `pattern` and `match` configure scoring; every other
 * column becomes a {{variable}}. Rows with no variable values are rejected.
 */
export function casesFromCSV(text: string): CsvImport {
  const rows = parseCSV(text);
  if (rows.length < 2) return { cases: [], vars: [], rejected: 0, error: 'Add a header row and at least one data row.' };

  const header = rows[0].map((h) => h.trim());
  const special = new Set(['expected', 'pattern', 'match']);
  const varCols = header
    .map((name, index) => ({ name, index }))
    .filter((c) => !special.has(c.name.toLowerCase()) && VAR_NAME.test(c.name));
  if (varCols.length === 0) {
    return { cases: [], vars: [], rejected: 0, error: 'No usable variable columns. Use names like ticket or question.' };
  }
  const col = (name: string) => header.findIndex((h) => h.toLowerCase() === name);
  const expectedIdx = col('expected');
  const patternIdx = col('pattern');
  const matchIdx = col('match');

  const cases: TestCase[] = [];
  let rejected = 0;
  for (const row of rows.slice(1)) {
    const vars: Record<string, string> = {};
    for (const c of varCols) vars[c.name] = (row[c.index] ?? '').trim();
    if (Object.values(vars).every((v) => v === '') || cases.length >= MAX_CASES) {
      rejected++;
      continue;
    }
    const tc: TestCase = { id: `case-${cases.length + 1}`, vars };
    const expected = expectedIdx >= 0 ? (row[expectedIdx] ?? '').trim() : '';
    const pattern = patternIdx >= 0 ? (row[patternIdx] ?? '').trim() : '';
    const match = matchIdx >= 0 ? (row[matchIdx] ?? '').trim().toLowerCase() : '';
    if (expected) tc.expected = expected;
    if (pattern) tc.pattern = pattern;
    if (match === 'exact' || match === 'contains') tc.match = match;
    cases.push(tc);
  }
  return { cases, vars: varCols.map((c) => c.name), rejected };
}
