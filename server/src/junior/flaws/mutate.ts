import { MUTATION_OPERATORS, type MutationOperator } from '@lp/shared';

export interface MutationResult {
  code: string;
  operator: MutationOperator;
  originalLine: string;
  mutatedLine: string;
  description: string;
}

/** One place an operator can change: `[start, end)` of the code is replaced by `replace(rng)`. */
interface Site {
  operator: MutationOperator;
  start: number;
  end: number;
  replace: (rng: () => number) => string;
}

interface Token {
  start: number;
  end: number;
  text: string;
}

const FLIPS: Record<string, string> = {
  '<=': '<',
  '<': '<=',
  '>=': '>',
  '>': '>=',
  '===': '!==',
  '!==': '===',
  '==': '!=',
  '!=': '==',
};

const STATUS_SWAPS: Record<string, string> = {
  '200': '201',
  '201': '200',
  '204': '200',
  '400': '422',
  '401': '403',
  '403': '401',
  '404': '400',
  '409': '400',
  '422': '400',
  '500': '503',
};

// Longest first, so `===` is never read as `==`.
const COMPARISON_OPS = ['===', '!==', '==', '!=', '<=', '>=', '<', '>'];
// Look like comparisons but are not: shifts, compound shifts, arrows.
const NEUTRAL_OPS = ['>>>=', '<<=', '>>=', '>>>', '<<', '>>', '=>'];

/** Marks every char inside a comment, string or template literal. Regex literals are not recognised. */
function maskRegions(code: string): Uint8Array {
  const n = code.length;
  const mask = new Uint8Array(n);

  // A '/"-string ends at its closing quote or, if unterminated, at the end of the line.
  const stringEnd = (i: number): number => {
    const quote = code.charAt(i);
    let j = i + 1;
    while (j < n && code.charAt(j) !== '\n') {
      if (code.charAt(j) === '\\') j += 2;
      else if (code.charAt(j) === quote) return j + 1;
      else j++;
    }
    return Math.min(j, n);
  };

  function templateEnd(i: number): number {
    let j = i + 1;
    while (j < n) {
      const c = code.charAt(j);
      if (c === '\\') j += 2;
      else if (c === '`') return j + 1;
      else if (c === '$' && code.charAt(j + 1) === '{') j = interpolationEnd(j + 2);
      else j++;
    }
    return n;
  }

  function interpolationEnd(i: number): number {
    let depth = 1;
    let j = i;
    while (j < n) {
      const c = code.charAt(j);
      if (c === "'" || c === '"') j = stringEnd(j);
      else if (c === '`') j = templateEnd(j);
      else if (c === '{') {
        depth++;
        j++;
      } else if (c === '}') {
        depth--;
        j++;
        if (depth === 0) return j;
      } else j++;
    }
    return n;
  }

  let i = 0;
  while (i < n) {
    const c = code.charAt(i);
    const d = code.charAt(i + 1);
    let end = i + 1;
    if (c === '/' && d === '/') {
      const nl = code.indexOf('\n', i);
      end = nl === -1 ? n : nl;
    } else if (c === '/' && d === '*') {
      const close = code.indexOf('*/', i + 2);
      end = close === -1 ? n : close + 2;
    } else if (c === "'" || c === '"') {
      end = stringEnd(i);
    } else if (c === '`') {
      end = templateEnd(i);
    } else {
      i++;
      continue;
    }
    mask.fill(1, i, end);
    i = end;
  }
  return mask;
}

/** A `<` right after a non-space and right before a letter (`Array<string>`) is a generic/JSX bracket. */
function isGenericOpen(code: string, i: number): boolean {
  return i > 0 && !/\s/.test(code.charAt(i - 1)) && /[A-Za-z]/.test(code.charAt(i + 1));
}

/** Positions of the `>` that close the generic opened at `i` (same line), or [] if it never closes. */
function genericClosers(code: string, mask: Uint8Array, i: number): number[] {
  const closers: number[] = [];
  let depth = 1;
  for (let j = i + 1; j < code.length && code.charAt(j) !== '\n'; j++) {
    if (mask[j]) continue;
    const c = code.charAt(j);
    if (c === '<') depth++;
    else if (c === '>' && code.charAt(j - 1) !== '=') {
      depth--;
      closers.push(j);
      if (depth === 0) return closers;
    }
  }
  return [];
}

function scanOperators(code: string, mask: Uint8Array): { comparisons: Token[]; logicals: Token[] } {
  const comparisons: Token[] = [];
  const logicals: Token[] = [];
  const skipGt = new Set<number>();
  let i = 0;
  while (i < code.length) {
    if (mask[i]) {
      i++;
      continue;
    }
    if (code.charAt(i) === '<' && isGenericOpen(code, i)) {
      for (const j of genericClosers(code, mask, i)) skipGt.add(j);
      i++;
      continue;
    }
    if (skipGt.has(i)) {
      i++;
      continue;
    }
    const neutral = NEUTRAL_OPS.find((op) => code.startsWith(op, i));
    if (neutral) {
      i += neutral.length;
      continue;
    }
    const cmp = COMPARISON_OPS.find((op) => code.startsWith(op, i));
    if (cmp) {
      comparisons.push({ start: i, end: i + cmp.length, text: cmp });
      i += cmp.length;
      continue;
    }
    const pair = code.slice(i, i + 2);
    if (pair === '&&' || pair === '||') {
      logicals.push({ start: i, end: i + 2, text: pair });
      i += 2;
      continue;
    }
    i++;
  }
  return { comparisons, logicals };
}

/** Walks back over `spaces` from `i`; returns the offset just after the previous non-matching char. */
function skipSpaceBack(code: string, i: number, spaces: RegExp): number {
  let p = i;
  while (p > 0 && spaces.test(code.charAt(p - 1))) p--;
  return p;
}

/** Walks forward over `spaces` from `i`; returns the offset of the next non-matching char. */
function skipSpaceForward(code: string, i: number, spaces: RegExp): number {
  let p = i;
  while (p < code.length && spaces.test(code.charAt(p))) p++;
  return p;
}

function collectSites(code: string): Site[] {
  const mask = maskRegions(code);
  const { comparisons, logicals } = scanOperators(code, mask);
  const sites: Site[] = [];

  for (const t of comparisons) {
    const flipped = FLIPS[t.text];
    if (flipped !== undefined) sites.push({ operator: 'flip-comparison', start: t.start, end: t.end, replace: () => flipped });
  }

  for (const t of logicals) {
    const swapped = t.text === '&&' ? '||' : '&&';
    sites.push({ operator: 'swap-logical', start: t.start, end: t.end, replace: () => swapped });
  }

  // off-by-one (a): integer literal that is a comparison operand or the sole content of `[…]`
  const cmpStarts = new Set(comparisons.map((t) => t.start));
  const cmpEnds = new Set(comparisons.map((t) => t.end));
  for (const m of code.matchAll(/\d+/g)) {
    const start = m.index;
    const end = start + m[0].length;
    if (mask[start] || m[0].length > 15 || (m[0].length > 1 && m[0].startsWith('0'))) continue;
    if (/[\w$.]/.test(code.charAt(start - 1)) || /[\w$.]/.test(code.charAt(end))) continue;
    const isOperand =
      cmpEnds.has(skipSpaceBack(code, start, /\s/)) || cmpStarts.has(skipSpaceForward(code, end, /\s/));
    const open = skipSpaceBack(code, start, /[ \t]/) - 1;
    const close = skipSpaceForward(code, end, /[ \t]/);
    const isSoleIndex =
      open >= 0 && code.charAt(open) === '[' && !mask[open] && code.charAt(close) === ']' && !mask[close];
    if (!isOperand && !isSoleIndex) continue;
    const n = Number(m[0]);
    // The direction is drawn only once this site has been chosen; 0 always goes up.
    sites.push({
      operator: 'off-by-one',
      start,
      end,
      replace: (rng) => String(rng() < 0.5 || n === 0 ? n + 1 : n - 1),
    });
  }

  // off-by-one (b): Number(…) / parseInt(…) with the closing paren on the same line
  for (const m of code.matchAll(/(?<![\w$.])(?:Number|parseInt)\(/g)) {
    const start = m.index;
    if (mask[start]) continue;
    let depth = 0;
    let close = -1;
    for (let j = start + m[0].length - 1; j < code.length && code.charAt(j) !== '\n'; j++) {
      if (mask[j]) continue;
      const c = code.charAt(j);
      if (c === '(') depth++;
      else if (c === ')' && --depth === 0) {
        close = j;
        break;
      }
    }
    if (close === -1) continue;
    // `+ 1` glued onto `Number(x).toFixed()` or `parseInt(x)[0]` would break the code.
    const after = code.slice(skipSpaceForward(code, close + 1, /[ \t]/));
    if (/^(?:\.|\[|\(|\?\.)/.test(after)) continue;
    const expr = code.slice(start, close + 1);
    sites.push({ operator: 'off-by-one', start, end: close + 1, replace: () => `${expr} + 1` });
  }

  for (const m of code.matchAll(/(\.(?:status|sendStatus)\([ \t]*)(\d+)[ \t]*\)/g)) {
    const swapped = STATUS_SWAPS[m[2] ?? ''];
    const start = m.index;
    if (swapped === undefined || mask[start]) continue;
    const digitsStart = start + (m[1] ?? '').length;
    sites.push({ operator: 'swap-status-code', start: digitsStart, end: digitsStart + (m[2] ?? '').length, replace: () => swapped });
  }

  for (const m of code.matchAll(/(?<![\w$.])await /g)) {
    if (mask[m.index]) continue;
    sites.push({ operator: 'drop-await', start: m.index, end: m.index + m[0].length, replace: () => '' });
  }

  for (const m of code.matchAll(
    /(?<![\w$.])if[ \t]*\([ \t]*(!?)[ \t]*[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*[ \t]*\)/g,
  )) {
    if (mask[m.index]) continue;
    const inverted = m[1] ? m[0].replace(/!\s*/, '') : m[0].replace(/\(([ \t]*)/, '($1!');
    sites.push({ operator: 'invert-condition', start: m.index, end: m.index + m[0].length, replace: () => inverted });
  }

  // Position order, then operator order, so a given rng value always picks the same site.
  const order = (s: Site) => MUTATION_OPERATORS.indexOf(s.operator);
  return sites.sort((a, b) => a.start - b.start || order(a) - order(b));
}

function describe(operator: MutationOperator, before: string, after: string): string {
  switch (operator) {
    case 'flip-comparison':
      return `flipped \`${before}\` to \`${after}\``;
    case 'off-by-one':
      return `changed \`${before}\` to \`${after}\` (off by one)`;
    case 'swap-status-code':
      return `changed status code \`${before}\` to \`${after}\``;
    case 'drop-await':
      return 'removed `await`';
    case 'invert-condition':
      return `inverted condition \`${before}\` to \`${after}\``;
    case 'swap-logical':
      return `swapped \`${before}\` to \`${after}\``;
  }
}

function lineAt(code: string, start: number, endOfChange: number): string {
  const lineStart = start === 0 ? 0 : code.lastIndexOf('\n', start - 1) + 1;
  const nl = code.indexOf('\n', endOfChange);
  return code.slice(lineStart, nl === -1 ? code.length : nl).replace(/\r$/, '');
}

export function mutateCode(code: string, rng: () => number): MutationResult | null {
  const sites = collectSites(code);
  if (sites.length === 0) return null;
  const site = sites[Math.floor(rng() * sites.length)];
  if (!site) return null;

  const before = code.slice(site.start, site.end);
  const after = site.replace(rng);
  const mutated = code.slice(0, site.start) + after + code.slice(site.end);
  return {
    code: mutated,
    operator: site.operator,
    originalLine: lineAt(code, site.start, site.end),
    mutatedLine: lineAt(mutated, site.start, site.start + after.length),
    description: describe(site.operator, before, after),
  };
}
