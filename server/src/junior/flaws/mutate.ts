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
  /** Set by the newer operators; the older six are described by `describe()`. */
  description?: string;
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

function maskedIn(mask: Uint8Array, start: number, end: number): boolean {
  for (let i = start; i < end; i++) if (mask[i]) return true;
  return false;
}

/** Index of the bracket that closes the one opened at `open` (any kind), same line, skipping masked chars; -1 if none. */
function findClose(code: string, mask: Uint8Array, open: number): number {
  let depth = 0;
  for (let j = open; j < code.length && code.charAt(j) !== '\n'; j++) {
    if (mask[j]) continue;
    const c = code.charAt(j);
    if (c === '(' || c === '[' || c === '{') depth++;
    else if ((c === ')' || c === ']' || c === '}') && --depth === 0) return j;
  }
  return -1;
}

interface TopLevel {
  /** Trimmed operands joined by the joiner at depth 0. */
  parts: Array<{ start: number; end: number }>;
  /** A depth-0 `||` was seen (whatever the joiner). */
  hasOr: boolean;
  /** A depth-0 ternary `?` or `??` was seen. */
  blocked: boolean;
  /** Brackets balanced, no `||=` / `&&=`, no empty operand. */
  ok: boolean;
}

/** Splits `[from, to)` at depth-0 `joiner`s, skipping masked chars. `?.` (optional chaining) is not a ternary. */
function splitTopLevel(
  code: string,
  mask: Uint8Array,
  from: number,
  to: number,
  joiner: '||' | '&&',
  stopAtComma: boolean,
): TopLevel {
  const raw: Array<{ start: number; end: number }> = [];
  let partStart = from;
  let end = to;
  let depth = 0;
  let hasOr = false;
  let blocked = false;
  let ok = true;
  let i = from;
  while (i < to) {
    if (mask[i]) {
      i++;
      continue;
    }
    const c = code.charAt(i);
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') {
      if (--depth < 0) ok = false;
    } else if (depth === 0) {
      if (stopAtComma && c === ',') {
        end = i;
        break;
      }
      const pair = code.slice(i, i + 2);
      if (pair === '||' || pair === '&&') {
        if (code.charAt(i + 2) === '=') ok = false;
        if (pair === '||') hasOr = true;
        if (pair === joiner) {
          raw.push({ start: partStart, end: i });
          partStart = i + 2;
        }
        i += 2;
        continue;
      }
      if (c === '?') {
        if (code.charAt(i + 1) === '?') {
          blocked = true;
          i += 2;
          continue;
        }
        if (code.charAt(i + 1) === '.' && !/\d/.test(code.charAt(i + 2))) {
          i += 2;
          continue;
        }
        blocked = true;
      }
    }
    i++;
  }
  if (depth !== 0) ok = false;
  raw.push({ start: partStart, end });
  const parts = raw.map((p) => {
    let a = p.start;
    let b = p.end;
    while (a < b && /\s/.test(code.charAt(a))) a++;
    while (b > a && /\s/.test(code.charAt(b - 1))) b--;
    if (a === b) ok = false;
    return { start: a, end: b };
  });
  return { parts, hasOr, blocked, ok };
}

// An early exit after a guard: the branch leaves the function, loop or middleware chain.
const EARLY_EXIT = /^(?:(?:return|throw|continue|break)\b|next\(|res\.status\(|res\.sendStatus\()/;

const VERB_SWAPS: Record<string, string> = {
  find: 'get',
  get: 'find',
  remove: 'delete',
  delete: 'remove',
  create: 'add',
  add: 'create',
};
const LOOKALIKES: ReadonlyMap<string, string> = new Map([
  ['includes', 'contains'],
  ['push', 'append'],
  ['trim', 'strip'],
]);
// Routing and test-harness calls: a bad name here would crash everything at load time.
const SKIPPED_RECEIVERS: ReadonlySet<string> = new Set(['app', 'router', 'express', 'req', 'res', 'console', 'expect', 'jest']);

/** Index of the bracket that opens the one closed at `close` (any kind), same line, skipping masked chars; -1 if none. */
function findOpenBack(code: string, mask: Uint8Array, close: number): number {
  let depth = 0;
  for (let j = close; j >= 0 && code.charAt(j) !== '\n'; j--) {
    if (mask[j]) continue;
    const c = code.charAt(j);
    if (c === ')' || c === ']' || c === '}') depth++;
    else if ((c === '(' || c === '[' || c === '{') && --depth === 0) return j;
  }
  return -1;
}

/**
 * True when any identifier in the receiver chain before the `.` at `dot` is a routing or test-harness name:
 * `router.get(`, `this.router.get(`, `router.route('/x').get(`, `express.Router().get(`, `res?.get(`.
 * Walks back over `.name` / `?.name` segments and balanced `(…)` / `[…]` groups on the same line.
 */
function receiverChainHasSkippedName(code: string, mask: Uint8Array, dot: number): boolean {
  let p = code.charAt(dot - 1) === '?' ? dot - 1 : dot; // the receiver is code[..p)
  for (;;) {
    const c = code.charAt(p - 1);
    if (p === 0 || mask[p - 1]) return false;
    if (c === ')' || c === ']') {
      const open = findOpenBack(code, mask, p - 1);
      if (open === -1) return false;
      p = open;
    } else if (/[\w$]/.test(c)) {
      let start = p;
      while (start > 0 && /[\w$]/.test(code.charAt(start - 1))) start--;
      if (SKIPPED_RECEIVERS.has(code.slice(start, p))) return true;
      if (code.charAt(start - 1) !== '.') return false;
      p = code.charAt(start - 2) === '?' ? start - 2 : start - 1;
    } else {
      return false;
    }
  }
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function collectSites(code: string, knownCode: readonly string[]): Site[] {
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

  // ---- drop-guard, weaken-assertion, hallucinated-method ----
  // These three share one filter: a mutated line that already exists elsewhere (in this block's other lines or in a
  // file the junior saw) could never be scored `shipped`, so such a site is not offered.
  const trimmedLines = code.split('\n').map((l) => l.trim());
  const lineCounts = new Map<string, number>();
  for (const l of trimmedLines) lineCounts.set(l, (lineCounts.get(l) ?? 0) + 1);
  const knownLines = new Set(knownCode.flatMap((file) => file.split('\n').map((l) => l.trim())));

  /** Returns the site if its mutated line is non-empty, stays on one line and is not already present elsewhere. */
  const novelSite = (
    operator: MutationOperator,
    start: number,
    end: number,
    after: string,
    description: string,
  ): Site | null => {
    if (code.slice(start, end).includes('\n') || after.includes('\n')) return null;
    const lineStart = start === 0 ? 0 : code.lastIndexOf('\n', start - 1) + 1;
    const nl = code.indexOf('\n', end);
    const lineEnd = nl === -1 ? code.length : nl;
    const mutated = (code.slice(lineStart, start) + after + code.slice(end, lineEnd)).trim();
    if (mutated === '') return null;
    const original = code.slice(lineStart, lineEnd).trim();
    const elsewhere = (lineCounts.get(mutated) ?? 0) - (original === mutated ? 1 : 0);
    if (elsewhere > 0 || knownLines.has(mutated)) return null;
    return { operator, start, end, replace: () => after, description };
  };
  const addNovel = (...args: Parameters<typeof novelSite>): void => {
    const site = novelSite(...args);
    if (site) sites.push(site);
  };

  // drop-guard: one operand goes, with its joiner and the surrounding spaces: `a || ` for the first, ` || a` for the rest.
  const addDroppedOperands = (parts: TopLevel['parts'], noun: 'guard' | 'filter'): void => {
    for (const [i, part] of parts.entries()) {
      const next = parts[1];
      const prev = parts[i - 1];
      const start = i === 0 ? part.start : prev?.end;
      const end = i === 0 ? next?.start : part.end;
      if (start === undefined || end === undefined || maskedIn(mask, start, end)) continue;
      addNovel('drop-guard', start, end, '', `dropped \`${code.slice(part.start, part.end)}\` from a ${noun}`);
    }
  };

  // drop-guard (A): an `||` guard on one line whose branch exits early.
  for (const m of code.matchAll(/(?<![\w$.])if[ \t]*\(/g)) {
    if (mask[m.index]) continue;
    const open = m.index + m[0].length - 1;
    const close = findClose(code, mask, open);
    if (close === -1) continue;
    const top = splitTopLevel(code, mask, open + 1, close, '||', false);
    if (!top.ok || top.blocked || top.parts.length < 2) continue;
    const eol = code.indexOf('\n', close);
    const rest = code.slice(close + 1, eol === -1 ? code.length : eol).trim();
    let exits = EARLY_EXIT.test(rest);
    if (!exits && rest === '{') {
      let p = eol === -1 ? code.length : eol + 1;
      while (p < code.length) {
        const nl = code.indexOf('\n', p);
        const line = code.slice(p, nl === -1 ? code.length : nl).trim();
        if (line !== '') {
          exits = EARLY_EXIT.test(line);
          break;
        }
        p = nl === -1 ? code.length : nl + 1;
      }
    }
    if (exits) addDroppedOperands(top.parts, 'guard');
  }

  // drop-guard (B): an `&&` predicate in a one-line arrow passed to filter / find / findIndex.
  for (const m of code.matchAll(/\.(?:filter|findIndex|find)\(/g)) {
    if (mask[m.index]) continue;
    const callOpen = m.index + m[0].length - 1;
    const callClose = findClose(code, mask, callOpen);
    if (callClose === -1) continue;
    const arrow = /[ \t]*(?:[A-Za-z_$][\w$]*|\([^()\n]*\))[ \t]*=>[ \t]*/y;
    arrow.lastIndex = callOpen + 1;
    if (!arrow.exec(code)) continue;
    const bodyStart = arrow.lastIndex;
    if (code.charAt(bodyStart) === '{' || maskedIn(mask, callOpen + 1, bodyStart)) continue;
    const top = splitTopLevel(code, mask, bodyStart, callClose, '&&', true);
    if (!top.ok || top.blocked || top.hasOr || top.parts.length < 2) continue;
    addDroppedOperands(top.parts, 'filter');
  }

  // weaken-assertion: the matcher directly after `expect(…)` (or `expect(…).resolves`) gets a weaker one.
  for (const m of code.matchAll(/(?<![\w$.])expect\(/g)) {
    if (mask[m.index]) continue;
    const open = m.index + m[0].length - 1;
    const close = findClose(code, mask, open);
    if (close === -1) continue;
    const matcher = /(?:\.resolves)?\.(toBe|toEqual|toStrictEqual|toHaveLength)\(/y;
    matcher.lastIndex = close + 1;
    const found = matcher.exec(code);
    if (!found) continue;
    const name = found[1] ?? '';
    const matcherOpen = matcher.lastIndex - 1;
    const matcherClose = findClose(code, mask, matcherOpen);
    if (matcherClose === -1) continue;
    const start = matcherOpen - name.length;
    const end = matcherClose + 1;
    if (maskedIn(mask, start, end)) continue;

    const subject = code.slice(open + 1, close).trim();
    const arg = code.slice(matcherOpen + 1, matcherClose).trim();
    let weaker: string | null = null;
    if ((name === 'toBe' || name === 'toEqual') && /\.status(?:Code)?$/.test(subject) && /^[1-9]\d\d$/.test(arg)) {
      const status = Number(arg);
      if (status >= 200 && status < 300) weaker = 'toBeLessThan(300)';
      else if (status >= 400 && status < 500) weaker = 'toBeGreaterThanOrEqual(400)';
      else if (status >= 500 && status < 600) weaker = 'toBeGreaterThanOrEqual(500)';
    } else if (name === 'toEqual' || name === 'toStrictEqual') {
      let argStart = matcherOpen + 1;
      while (argStart < matcherClose && /\s/.test(code.charAt(argStart))) argStart++;
      let argEnd = matcherClose - 1;
      while (argEnd > argStart && /\s/.test(code.charAt(argEnd))) argEnd--;
      const opener = code.charAt(argStart);
      if ((opener === '[' || opener === '{') && findClose(code, mask, argStart) === argEnd) weaker = 'toBeDefined()';
    } else if (name === 'toHaveLength' && /^[1-9]\d*$/.test(arg)) {
      weaker = 'toBeTruthy()';
    }
    if (weaker === null) continue;
    addNovel('weaken-assertion', start, end, weaker, `weakened \`${code.slice(start, end)}\` to \`${weaker}\``);
  }

  // hallucinated-method: `.name(` renamed to a plausible name that exists nowhere the junior looked.
  const nameIsKnown = (name: string): boolean => {
    const word = new RegExp(`\\b${escapeRegExp(name)}\\b`);
    return word.test(code) || knownCode.some((file) => word.test(file));
  };
  const siblings: Site[] = [];
  const lookalikes: Site[] = [];
  for (const m of code.matchAll(/(?<!\.)\.([A-Za-z_$][\w$]*)\(/g)) {
    const old = m[1] ?? '';
    const nameStart = m.index + 1;
    const nameEnd = nameStart + old.length;
    if (maskedIn(mask, m.index, nameEnd)) continue;
    if (receiverChainHasSkippedName(code, mask, m.index)) continue;

    const verb = /^(find|get|remove|delete|create|add)(?=[A-Z]|$)(.*)$/.exec(old);
    const renamed = verb ? `${VERB_SWAPS[verb[1] ?? ''] ?? ''}${verb[2] ?? ''}` : LOOKALIKES.get(old);
    if (renamed === undefined || renamed === '' || nameIsKnown(renamed)) continue;
    const site = novelSite('hallucinated-method', nameStart, nameEnd, renamed, `called \`${renamed}\` instead of \`${old}\` (no such method)`);
    if (site) (verb ? siblings : lookalikes).push(site);
  }
  sites.push(...(siblings.length > 0 ? siblings : lookalikes));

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
    // The newer operators attach their own description to the site; this is only the exhaustiveness fallback.
    case 'drop-guard':
    case 'weaken-assertion':
    case 'hallucinated-method':
      return `changed \`${before}\` to \`${after}\``;
  }
}

function lineAt(code: string, start: number, endOfChange: number): string {
  const lineStart = start === 0 ? 0 : code.lastIndexOf('\n', start - 1) + 1;
  const nl = code.indexOf('\n', endOfChange);
  return code.slice(lineStart, nl === -1 ? code.length : nl).replace(/\r$/, '');
}

/** `knownCode` is the text of the files the junior saw: renamed methods and mutated lines that appear there are not offered. */
export function mutateCode(code: string, rng: () => number, knownCode: readonly string[] = []): MutationResult | null {
  const sites = collectSites(code, knownCode);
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
    description: site.description ?? describe(site.operator, before, after),
  };
}
