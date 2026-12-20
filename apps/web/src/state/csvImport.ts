import type { Category, Guest, Rsvp } from '@vivaha/shared';

export interface InvalidCsvRow {
  row: number;
  id?: string;
  reason: string;
}

export interface CsvImportResult {
  validGuests: Guest[];
  invalidRows: InvalidCsvRow[];
  headerError?: string;
}

const EXPECTED_HEADER = [
  'id',
  'name',
  'age',
  'category',
  'groupId',
  'rsvp',
  'wheelchair',
  'medical',
  'pregnant',
  'wantsWarm',
  'vip',
  'hostFamily',
  'cannotSitWith',
  'mustSitWith',
] as const;

const VALID_CATEGORIES = new Set<Category>(['family', 'relatives', 'friends', 'vip']);
const VALID_RSVPS = new Set<Rsvp>(['confirmed', 'pending', 'cancelled']);

function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  fields.push(cur.trim());
  return fields;
}

function parseBool(raw: string): boolean | null {
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return null;
}

function parseRefList(raw: string): string[] {
  if (!raw) return [];
  return raw
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** Parse and validate guest CSV per PRD 10.4; keeps valid rows and reports invalid rows by line number. */
export function parseGuestCsv(csvText: string): CsvImportResult {
  const rawLines = csvText.replace(/^\uFEFF/, '').split(/\r?\n/);
  while (rawLines.length > 0 && rawLines[rawLines.length - 1].trim() === '') {
    rawLines.pop();
  }

  if (rawLines.length === 0) {
    return { validGuests: [], invalidRows: [], headerError: 'CSV file is empty' };
  }

  const header = splitCsvLine(rawLines[0]);
  const headerMismatch =
    header.length !== EXPECTED_HEADER.length ||
    EXPECTED_HEADER.some((col, idx) => header[idx] !== col);
  if (headerMismatch) {
    return {
      validGuests: [],
      invalidRows: [],
      headerError: `Header must match PRD 10.4 columns: ${EXPECTED_HEADER.join(',')}`,
    };
  }

  const seenIds = new Set<string>();
  const staged: Array<{ row: number; guest: Guest }> = [];
  const invalidRows: InvalidCsvRow[] = [];

  for (let i = 1; i < rawLines.length; i++) {
    const line = rawLines[i].trim();
    if (!line) continue;
    const rowNumber = i + 1;
    const cols = splitCsvLine(line);
    if (cols.length !== EXPECTED_HEADER.length) {
      invalidRows.push({
        row: rowNumber,
        id: cols[0] || undefined,
        reason: `Expected ${EXPECTED_HEADER.length} columns, found ${cols.length}`,
      });
      continue;
    }

    const [
      id,
      name,
      ageRaw,
      catRaw,
      groupRaw,
      rsvpRaw,
      wcRaw,
      medRaw,
      pregRaw,
      warmRaw,
      vipRaw,
      hostRaw,
      cannotRaw,
      mustRaw,
    ] = cols;

    if (!id) {
      invalidRows.push({ row: rowNumber, reason: 'Missing guest id' });
      continue;
    }
    if (seenIds.has(id)) {
      invalidRows.push({ row: rowNumber, id, reason: `Duplicate guest id ${id}` });
      continue;
    }
    if (!name) {
      invalidRows.push({ row: rowNumber, id, reason: 'Missing guest name' });
      continue;
    }

    const age = Number(ageRaw);
    if (ageRaw === '' || !Number.isInteger(age) || age < 0 || age > 110) {
      invalidRows.push({ row: rowNumber, id, reason: 'Age must be between 0 and 110' });
      continue;
    }
    if (!VALID_CATEGORIES.has(catRaw as Category)) {
      invalidRows.push({ row: rowNumber, id, reason: `Unknown category ${catRaw}` });
      continue;
    }
    if (!VALID_RSVPS.has(rsvpRaw as Rsvp)) {
      invalidRows.push({ row: rowNumber, id, reason: `Unknown RSVP status ${rsvpRaw}` });
      continue;
    }

    const flags = [
      ['wheelchair', parseBool(wcRaw)],
      ['medical', parseBool(medRaw)],
      ['pregnant', parseBool(pregRaw)],
      ['wantsWarm', parseBool(warmRaw)],
      ['vip', parseBool(vipRaw)],
      ['hostFamily', parseBool(hostRaw)],
    ] as const;

    const badFlag = flags.find(([, val]) => val === null);
    if (badFlag) {
      invalidRows.push({
        row: rowNumber,
        id,
        reason: `Field ${badFlag[0]} must be true or false`,
      });
      continue;
    }

    seenIds.add(id);
    staged.push({
      row: rowNumber,
      guest: {
        id,
        name,
        age,
        category: catRaw as Category,
        groupId: groupRaw || null,
        rsvp: rsvpRaw as Rsvp,
        wheelchair: flags[0][1]!,
        medical: flags[1][1]!,
        pregnant: flags[2][1]!,
        wantsWarm: flags[3][1]!,
        vip: flags[4][1]!,
        hostFamily: flags[5][1]!,
        cannotSitWith: parseRefList(cannotRaw),
        mustSitWith: parseRefList(mustRaw),
      },
    });
  }

  // Pass 2: verify cannotSitWith & mustSitWith references exist among valid rows (fixed-point loop)
  const validIdSet = new Set(staged.map((s) => s.guest.id));
  let kept = staged;
  let changed = true;
  while (changed) {
    changed = false;
    const next: Array<{ row: number; guest: Guest }> = [];
    for (const item of kept) {
      const missingCannot = item.guest.cannotSitWith.find((ref) => !validIdSet.has(ref));
      if (missingCannot) {
        invalidRows.push({
          row: item.row,
          id: item.guest.id,
          reason: `Unknown guest id ${missingCannot} in cannotSitWith`,
        });
        validIdSet.delete(item.guest.id);
        changed = true;
        continue;
      }
      const missingMust = item.guest.mustSitWith.find((ref) => !validIdSet.has(ref));
      if (missingMust) {
        invalidRows.push({
          row: item.row,
          id: item.guest.id,
          reason: `Unknown guest id ${missingMust} in mustSitWith`,
        });
        validIdSet.delete(item.guest.id);
        changed = true;
        continue;
      }
      next.push(item);
    }
    kept = next;
  }

  invalidRows.sort((a, b) => a.row - b.row);
  return {
    validGuests: kept.map((k) => k.guest),
    invalidRows,
  };
}
