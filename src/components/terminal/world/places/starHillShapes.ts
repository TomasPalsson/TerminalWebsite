/** The figures, drawn on a unit square (x right, y up). Edges are listed in the order they draw themselves. */
export type Shape = {
  key: string
  name: string
  /** Words in a category's name that call for this figure */
  hints: string[]
  stars: [number, number][]
  edges: [number, number][]
}

export const SHAPES: Shape[] = [
  {
    key: 'hammer',
    name: 'The Hammer',
    hints: ['lang', 'code'],
    stars: [[-0.8, 0.7], [0.5, 0.7], [0.8, 0.4], [0.5, 0.1], [-0.15, 0.1], [-0.8, 0.1], [-0.15, -0.4], [-0.15, -0.95]],
    edges: [[7, 6], [6, 4], [4, 5], [5, 0], [0, 1], [1, 2], [2, 3], [3, 4]],
  },
  {
    key: 'raven',
    name: 'The Raven',
    hints: ['ai', 'ml', 'agent'],
    stars: [[-1, 0.35], [-0.6, 0.5], [-0.35, 0.2], [0.2, 0.35], [1, -0.3], [0.55, 0], [-0.1, -0.35], [-0.2, -0.85], [0.3, -0.6]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 2], [6, 7], [3, 8], [8, 5]],
  },
  {
    key: 'cloud',
    name: 'The Cloud',
    hints: ['cloud', 'infra', 'aws'],
    stars: [[-1, -0.3], [-0.8, 0.1], [-0.4, 0.35], [0, 0.2], [0.4, 0.5], [0.85, 0.2], [1, -0.25], [0.5, -0.4], [-0.3, -0.45]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 0]],
  },
  {
    key: 'loom',
    name: 'The Loom',
    hints: ['web', 'front', 'back'],
    stars: [[-0.8, 0.8], [0.8, 0.8], [0.8, -0.8], [-0.8, -0.8], [-0.27, 0.8], [0.27, 0.8], [-0.27, -0.8], [0.27, -0.8], [-0.5, 0.15], [0.5, -0.2]],
    edges: [[0, 4], [4, 5], [5, 1], [1, 2], [2, 7], [7, 6], [6, 3], [3, 0], [4, 6], [5, 7], [8, 9]],
  },
  {
    key: 'ship',
    name: 'The Longship',
    hints: ['spoken', 'speak', 'human'],
    stars: [[-1, 0.1], [-0.55, -0.4], [0.55, -0.4], [1, 0], [0, 0.1], [0, 0.95], [0.65, 0.7], [0.65, 0.05], [-1.15, 0.5]],
    edges: [[8, 0], [0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4]],
  },
  {
    key: 'ladder',
    name: 'The Ladder',
    hints: ['tool', 'devops', 'process'],
    stars: [[-0.4, 1], [0.4, 1], [-0.55, -1], [0.55, -1], [-0.45, 0.35], [0.45, 0.35], [-0.5, -0.35], [0.5, -0.35]],
    edges: [[0, 1], [0, 4], [4, 6], [6, 2], [2, 3], [3, 7], [7, 5], [5, 1], [4, 5], [6, 7]],
  },
  {
    key: 'lantern',
    name: 'The Lantern',
    hints: ['data', 'base'],
    stars: [[0, 1], [-0.4, 0.5], [0.4, 0.5], [-0.4, -0.5], [0.4, -0.5], [0, -0.9], [0, 0]],
    edges: [[0, 1], [0, 2], [1, 3], [2, 4], [3, 5], [4, 5], [1, 2], [3, 4], [6, 1]],
  },
  {
    key: 'key',
    name: 'The Key',
    hints: ['secur', 'auth'],
    stars: [[-0.6, 0.8], [-0.2, 1], [0.2, 0.8], [0, 0.4], [0, -0.2], [0, -0.9], [0.4, -0.9], [0.4, -0.5]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6], [6, 7], [7, 4]],
  },
]

/** Which way a star's label should lie: away from the lines that meet there, so it keeps clear of them */
export function outward(shape: Pick<Shape, 'stars' | 'edges'>, index: number): [number, number] {
  const [sx, sy] = shape.stars[index]
  let [dx, dy] = [0, 0]
  for (const [a, b] of shape.edges) {
    if (a !== index && b !== index) continue
    const [ox, oy] = shape.stars[a === index ? b : a]
    const len = Math.hypot(ox - sx, oy - sy) || 1
    dx -= (ox - sx) / len
    dy -= (oy - sy) / len
  }
  const len = Math.hypot(dx, dy)
  // A star with no lines, or lines that cancel, takes its label to the right
  return len < 0.2 ? [1, 0] : [dx / len, dy / len]
}
