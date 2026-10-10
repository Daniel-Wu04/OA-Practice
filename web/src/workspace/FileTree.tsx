import { useMemo, useState } from 'react';
import type { FileEntry } from '@lp/shared';
import styles from './Workspace.module.css';

interface DirNode {
  kind: 'dir';
  name: string;
  path: string;
  children: TreeNode[];
}
interface FileNode {
  kind: 'file';
  name: string;
  entry: FileEntry;
}
type TreeNode = DirNode | FileNode;

function sortNodes(nodes: TreeNode[]): void {
  nodes.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'dir' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  for (const node of nodes) if (node.kind === 'dir') sortNodes(node.children);
}

function buildTree(files: FileEntry[]): TreeNode[] {
  const root: DirNode = { kind: 'dir', name: '', path: '', children: [] };
  for (const entry of files) {
    const parts = entry.path.split('/');
    let dir = root;
    for (const part of parts.slice(0, -1)) {
      let next = dir.children.find((c): c is DirNode => c.kind === 'dir' && c.name === part);
      if (!next) {
        next = { kind: 'dir', name: part, path: dir.path ? `${dir.path}/${part}` : part, children: [] };
        dir.children.push(next);
      }
      dir = next;
    }
    dir.children.push({ kind: 'file', name: parts[parts.length - 1] ?? entry.path, entry });
  }
  sortNodes(root.children);
  return root.children;
}

function LockIcon() {
  return (
    <svg className={styles.lock} role="img" aria-label="read-only" viewBox="0 0 16 16" width="12" height="12">
      <rect x="3" y="7" width="10" height="7" rx="1" fill="currentColor" />
      <path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

interface FileTreeProps {
  files: FileEntry[];
  activePath: string | null;
  onOpen: (path: string) => void;
}

export function FileTree({ files, activePath, onOpen }: FileTreeProps) {
  const tree = useMemo(() => buildTree(files), [files]);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());

  const toggle = (path: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (!next.delete(path)) next.add(path);
      return next;
    });

  const renderNodes = (nodes: TreeNode[], depth: number) => (
    <ul className={styles.treeList}>
      {nodes.map((node) => {
        const indent = { paddingLeft: 8 + depth * 14 };
        if (node.kind === 'dir') {
          const open = !collapsed.has(node.path);
          return (
            <li key={`dir:${node.path}`}>
              <button
                type="button"
                className={styles.treeRow}
                style={indent}
                aria-expanded={open}
                onClick={() => toggle(node.path)}
              >
                <span className={styles.chevron} aria-hidden="true">
                  {open ? '▾' : '▸'}
                </span>
                {node.name}
              </button>
              {open && renderNodes(node.children, depth + 1)}
            </li>
          );
        }
        const { entry } = node;
        const active = entry.path === activePath;
        return (
          <li key={`file:${entry.path}`}>
            <button
              type="button"
              className={`${styles.treeRow} ${active ? styles.treeRowActive : ''}`}
              style={indent}
              aria-current={active ? 'true' : undefined}
              title={entry.path}
              onClick={() => onOpen(entry.path)}
            >
              <span className={styles.fileName}>{node.name}</span>
              {entry.isTest && <span className={styles.badge}>test</span>}
              {entry.readOnly && <LockIcon />}
            </button>
          </li>
        );
      })}
    </ul>
  );

  return renderNodes(tree, 0);
}
