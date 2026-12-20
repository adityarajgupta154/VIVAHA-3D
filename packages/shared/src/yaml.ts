function stripComment(line: string): string {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === '#' && !inSingle && !inDouble) {
      if (i === 0 || /\s/.test(line[i - 1])) return line.slice(0, i);
    }
  }
  return line;
}

function splitFlowItems(body: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (!inSingle && !inDouble) {
      if (ch === '{' || ch === '[') depth++;
      else if (ch === '}' || ch === ']') depth--;
      else if (ch === ',' && depth === 0) {
        out.push(body.slice(start, i));
        start = i + 1;
      }
    }
  }
  const tail = body.slice(start).trim();
  if (tail) out.push(tail);
  return out;
}

function parseScalar(raw: string): unknown {
  const s = raw.trim();
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === 'null' || s === '~') return null;
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return s;
}

export function parseValue(raw: string): unknown {
  const s = raw.trim();
  if (s.startsWith('{') && s.endsWith('}')) {
    const obj: Record<string, unknown> = {};
    for (const part of splitFlowItems(s.slice(1, -1))) {
      const colon = part.indexOf(':');
      if (colon === -1) throw new Error(`Invalid flow mapping entry: ${part}`);
      const key = part.slice(0, colon).trim();
      obj[key] = parseValue(part.slice(colon + 1));
    }
    return obj;
  }
  if (s.startsWith('[') && s.endsWith(']')) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    return splitFlowItems(inner).map((item) => parseValue(item));
  }
  return parseScalar(s);
}

interface Line {
  indent: number;
  text: string;
}

function parseBlock(lines: Line[], index: number, indent: number): [unknown, number] {
  if (index >= lines.length) return [{}, index];
  const isSeq = lines[index].text.startsWith('- ');
  if (isSeq) {
    const arr: unknown[] = [];
    let i = index;
    while (i < lines.length && lines[i].indent === indent && lines[i].text.startsWith('- ')) {
      const rest = lines[i].text.slice(2).trim();
      if (rest) {
        arr.push(parseValue(rest));
        i++;
      } else {
        const [child, next] = parseBlock(lines, i + 1, lines[i + 1]?.indent ?? indent + 2);
        arr.push(child);
        i = next;
      }
    }
    return [arr, i];
  }

  const obj: Record<string, unknown> = {};
  let i = index;
  while (i < lines.length && lines[i].indent === indent && !lines[i].text.startsWith('- ')) {
    const line = lines[i].text;
    const colon = line.indexOf(':');
    if (colon === -1) throw new Error(`Invalid YAML line: ${line}`);
    const key = line.slice(0, colon).trim();
    const rest = line.slice(colon + 1).trim();
    if (rest) {
      obj[key] = parseValue(rest);
      i++;
    } else if (i + 1 < lines.length && lines[i + 1].indent > indent) {
      const [child, next] = parseBlock(lines, i + 1, lines[i + 1].indent);
      obj[key] = child;
      i = next;
    } else {
      obj[key] = null;
      i++;
    }
  }
  return [obj, i];
}

export function parseYaml(source: string): Record<string, unknown> {
  const lines: Line[] = [];
  for (const rawLine of source.split(/\r?\n/)) {
    const clean = stripComment(rawLine).replace(/\s+$/, '');
    if (!clean.trim()) continue;
    const indent = clean.length - clean.trimStart().length;
    lines.push({ indent, text: clean.trimStart() });
  }
  if (lines.length === 0) return {};
  const [root] = parseBlock(lines, 0, lines[0].indent);
  if (typeof root !== 'object' || root === null || Array.isArray(root)) {
    throw new Error('YAML root must be a mapping');
  }
  return root as Record<string, unknown>;
}
