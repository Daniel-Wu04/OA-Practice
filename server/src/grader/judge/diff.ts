import { createTwoFilesPatch } from 'diff';

/** Unified diff of every path whose content differs (a missing file counts as ''). '' when nothing differs. */
export function makeUnifiedDiff(before: Record<string, string>, after: Record<string, string>): string {
  const paths = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  return paths
    .flatMap((path) => {
      const oldText = before[path] ?? '';
      const newText = after[path] ?? '';
      return oldText === newText ? [] : [createTwoFilesPatch(path, path, oldText, newText, '', '', { context: 2 })];
    })
    .join('');
}
