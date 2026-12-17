import type { Card } from '@lp/shared';

export const graphs: Card[] = [
  {
    id: 'graph-representations',
    topic: 'graphs',
    question: 'Adjacency list or adjacency matrix: how do they compare for a graph with V vertices and E edges?',
    answer:
      'List: O(V + E) space; listing a vertex\u2019s neighbours is fast. Best for sparse graphs, which is most of them.\nMatrix: O(V²) space; checking whether one edge exists is O(1). Fine for small or dense graphs.',
    right: 'List: O(V + E) space. Matrix: O(V²) space but an O(1) edge check',
    wrong: [
      'List: O(V²) space. Matrix: O(V + E) space',
      'Both use O(V + E) space',
      'List: O(E²) space. Matrix: O(V) space',
    ],
  },
  {
    id: 'graph-bfs',
    topic: 'graphs',
    question: 'Breadth-first search (BFS): which data structure, what cost, and what is it known for?',
    answer:
      'A queue. It visits vertices in layers: everything 1 edge away, then 2, and so on.\nO(V + E) time, O(V) space.\nIt finds the shortest path, counted in edges, in an unweighted graph.',
    right: 'A queue; O(V + E); shortest paths in unweighted graphs',
    wrong: [
      'A stack; O(V + E); shortest paths in weighted graphs',
      'A queue; O(V · E); minimum spanning trees',
      'A heap; O(E log V); shortest paths in unweighted graphs',
    ],
  },
  {
    id: 'graph-dfs',
    topic: 'graphs',
    question: 'Depth-first search (DFS): which data structure, what cost, and what is it used for?',
    answer:
      'A stack, or recursion (which uses the call stack). It follows one path as deep as it goes, then backtracks.\nO(V + E) time, O(V) space.\nUsed for cycle detection, topological sort, connected components and "is there a path".',
    right: 'A stack or recursion; O(V + E); cycle detection and topological sort',
    wrong: [
      'A queue; O(V + E); shortest paths in unweighted graphs',
      'A stack or recursion; O(V²) always; shortest paths',
      'A heap; O(E log V); cycle detection',
    ],
  },
  {
    id: 'graph-bfs-shortest-path',
    topic: 'graphs',
    question: 'Shortest path in an unweighted graph: BFS or DFS, and why?',
    answer:
      'BFS. It reaches vertices in order of distance from the start, so the first time it reaches a vertex is by a shortest path.\nDFS can reach the same vertex by a long detour first.',
    right: 'BFS, because it reaches vertices in order of distance from the start',
    wrong: [
      'DFS, because it follows paths to the end first',
      'Either: both always find the shortest path',
      'Neither: only Dijkstra can find shortest paths',
    ],
  },
  {
    id: 'graph-visited-set',
    topic: 'graphs',
    question: 'Why do graph traversals keep a visited set, when tree traversals do not?',
    answer:
      'A graph can have cycles and several paths to the same vertex. Without a visited set the traversal revisits vertices: an endless loop on a cycle, or huge repeated work.\nA tree has exactly one path to each node, so it cannot happen there.',
    right: 'Graphs can have cycles, so without it the traversal can loop forever',
    wrong: [
      'To keep the vertices in sorted order',
      'To record the shortest distance to each vertex',
      'To count the edges of the graph',
    ],
  },
  {
    id: 'graph-dijkstra',
    topic: 'graphs',
    question: 'Dijkstra\u2019s algorithm: what does it compute, at what cost, and what is its restriction?',
    answer:
      'Shortest paths from one source to every vertex in a weighted graph.\nO((V + E) log V) with a binary heap as the priority queue.\nEdge weights must be non-negative: with a negative edge it can give wrong answers.',
    right: 'Single-source shortest paths with non-negative weights; O((V + E) log V) with a heap',
    wrong: [
      'Single-source shortest paths with any weights; O(V + E)',
      'All-pairs shortest paths; O(V³)',
      'A minimum spanning tree; O(E log V)',
    ],
  },
  {
    id: 'graph-negative-weights',
    topic: 'graphs',
    question: 'Which shortest-path algorithm handles negative edge weights, and what does it cost?',
    answer:
      'Bellman-Ford: O(V · E). It relaxes every edge V − 1 times.\nOne more round that still improves a distance means there is a negative cycle, so it detects those too.',
    right: 'Bellman-Ford, O(V · E); it also detects negative cycles',
    wrong: [
      'Dijkstra, O((V + E) log V); negative edges are fine',
      'BFS, O(V + E); weights do not matter',
      'Kruskal, O(E log E); it also detects negative cycles',
    ],
  },
  {
    id: 'graph-topological-sort',
    topic: 'graphs',
    question: 'What is a topological sort, which graphs have one, and what does it cost?',
    answer:
      'An ordering of the vertices in which every edge u → v has u before v (for example, courses after their prerequisites).\nOnly directed acyclic graphs (DAGs) have one.\nO(V + E), by Kahn\u2019s algorithm (keep removing vertices with no incoming edges) or by DFS finishing order reversed.',
    right: 'An order of a directed acyclic graph where every edge points forward; O(V + E)',
    wrong: [
      'An order of any graph by number of neighbours; O(V log V)',
      'The shortest route through every vertex; O(V²)',
      'An order of an undirected graph by distance from a root; O(V + E)',
    ],
  },
  {
    id: 'graph-directed-cycle',
    topic: 'graphs',
    question: 'How do you detect a cycle in a directed graph?',
    answer:
      'DFS with three states per vertex: unvisited, in progress (on the current path), done.\nAn edge to an "in progress" vertex is a cycle. An edge to a "done" vertex is not: that is just a second route to it.\nOr run Kahn\u2019s algorithm: if it cannot output every vertex, there is a cycle. O(V + E).',
    right: 'DFS that finds an edge back to a vertex still on the current path',
    wrong: [
      'DFS that finds an edge to any already visited vertex',
      'Counting edges: more than V − 1 means a cycle',
      'BFS that reaches the last vertex',
    ],
  },
  {
    id: 'graph-union-find',
    topic: 'graphs',
    question: 'Union-Find (disjoint set): what does it do, and what do its operations cost?',
    answer:
      'It tracks which group each item belongs to. find(x) returns the group\u2019s representative; union(a, b) merges two groups.\nWith path compression and union by rank, both are nearly O(1) amortized.\nUsed for connected components, cycle detection in undirected graphs and Kruskal\u2019s algorithm.',
    right: 'Tracks which group each item is in; find and union are nearly O(1) amortized',
    wrong: [
      'Keeps items sorted; find and union are O(log n)',
      'Finds shortest paths; find and union are O(V + E)',
      'Tracks which group each item is in; find is O(n) even when optimised',
    ],
  },
  {
    id: 'graph-minimum-spanning-tree',
    topic: 'graphs',
    question: 'What is a minimum spanning tree, and which two algorithms build one?',
    answer:
      'The cheapest set of edges that connects every vertex of a connected, weighted, undirected graph. It has V − 1 edges and no cycle.\nKruskal: sort the edges, add each one that does not close a cycle (Union-Find). O(E log E).\nPrim: grow from one vertex, always adding the cheapest edge leaving the tree (heap). O(E log V).',
    right: 'The cheapest edges connecting every vertex (V − 1 of them); Kruskal and Prim',
    wrong: [
      'The shortest path visiting every vertex (V of them); Dijkstra and Bellman-Ford',
      'The cheapest edges connecting every vertex (V + 1 of them); BFS and DFS',
      'The tree with the fewest levels (log V of them); Kruskal and Prim',
    ],
  },
  {
    id: 'graph-connected-components',
    topic: 'graphs',
    question: 'How do you count the connected components of an undirected graph?',
    answer:
      'Loop over every vertex. Each time you meet an unvisited one, start a BFS or DFS from it, which marks its whole component, and add one to the count.\nO(V + E). Union-Find also works.',
    right: 'Start a BFS or DFS from every unvisited vertex and count the starts; O(V + E)',
    wrong: [
      'Run one BFS from any vertex and count its levels; O(V + E)',
      'Sort the edges and count the distinct weights; O(E log E)',
      'Count the vertices that have no neighbours; O(V)',
    ],
  },
  {
    id: 'graph-grid-traversal',
    topic: 'graphs',
    question: 'Counting islands in a grid of r rows and c columns with BFS or DFS: time and space?',
    answer:
      'O(r · c) time and O(r · c) space.\nA grid is a graph: each cell is a vertex with edges to its 4 neighbours. Each cell is visited once; the visited marks (or the queue, or the recursion) can hold every cell.',
    right: 'O(r · c) time and O(r · c) space',
    wrong: ['O(r + c) time and O(1) space', 'O((r · c)²) time and O(r · c) space', 'O(r · c · log(r · c)) time and O(1) space'],
  },
  {
    id: 'graph-tree-definition',
    topic: 'graphs',
    question: 'In graph terms, what is a tree?',
    answer: 'A connected, undirected graph with no cycles.\nWith n vertices it has exactly n − 1 edges, and exactly one path between any two vertices.',
    right: 'Connected with no cycles: n vertices and exactly n − 1 edges',
    wrong: [
      'Connected with n vertices and exactly n edges',
      'Directed, with exactly two edges leaving every vertex',
      'Any graph in which no vertex is isolated',
    ],
  },
  {
    id: 'graph-bfs-pop-side',
    topic: 'graphs',
    question: 'What changes if queue.popleft() is replaced by queue.pop()?',
    code: `from collections import deque

def visit(graph, start):
    seen = {start}
    queue = deque([start])
    while queue:
        node = queue.popleft()
        for nxt in graph[node]:
            if nxt not in seen:
                seen.add(nxt)
                queue.append(nxt)`,
    answer:
      'pop() takes the newest item instead of the oldest, so the deque acts as a stack.\nThe traversal becomes depth-first in style: it still visits every reachable vertex once in O(V + E), but no longer in order of distance from the start.',
    right: 'It becomes a depth-first-style traversal, no longer in order of distance',
    wrong: ['It loops forever', 'It visits some vertices twice', 'Nothing: the visiting order is the same'],
  },
  {
    id: 'graph-floyd-warshall',
    topic: 'graphs',
    question: 'Floyd-Warshall: what does it compute, and at what cost?',
    answer:
      'Shortest paths between every pair of vertices.\nO(V³) time and O(V²) space: three nested loops over the vertices.\nIt allows negative edges, as long as there is no negative cycle. Practical only for small graphs.',
    right: 'Shortest paths between all pairs; O(V³) time, O(V²) space',
    wrong: [
      'Shortest paths from one source; O(V²) time, O(V) space',
      'A minimum spanning tree; O(V³) time, O(V²) space',
      'A topological order; O(V + E) time, O(V) space',
    ],
  },
];
