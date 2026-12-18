/** A name to write beside a dot on the map: where the dot is, how wide and tall the name is written, in map pixels */
export type Label = { x: number; y: number; width: number; height: number; gap: number }
export type Placed = { x: number; y: number; align: 'center' | 'left' | 'right' }
type Box = { x0: number; y0: number; x1: number; y1: number }

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1

/** Above the dot, below it, to its right, to its left: the four spots a name is tried in, as a box and where to write */
function spots({ x, y, width, height, gap }: Label): [Box, Placed][] {
  const half = width / 2
  return [
    [{ x0: x - half, y0: y - gap - height, x1: x + half, y1: y - gap }, { x, y: y - gap, align: 'center' }],
    [{ x0: x - half, y0: y + gap, x1: x + half, y1: y + gap + height }, { x, y: y + gap + height, align: 'center' }],
    [{ x0: x + gap, y0: y - height / 2, x1: x + gap + width, y1: y + height / 2 }, { x: x + gap, y: y + height / 2, align: 'left' }],
    [{ x0: x - gap - width, y0: y - height / 2, x1: x - gap, y1: y + height / 2 }, { x: x - gap, y: y + height / 2, align: 'right' }],
  ]
}

/** Kept clear at the paper's edge, under its frame */
const MARGIN = 4

/** Moves a box sideways until it is on the paper */
function onPaper(box: Box, place: Placed, size: number): [Box, Placed] {
  const shift = Math.max(0, MARGIN - box.x0) - Math.max(0, box.x1 - size + MARGIN)
  return [{ ...box, x0: box.x0 + shift, x1: box.x1 + shift }, { ...place, x: place.x + shift }]
}

/**
 * Where to write each name so that none covers another or another's dot and none runs off a paper `size` wide. The
 * first are placed first (the places before the sights) and get the spot above their dot whenever it is free; a name
 * with no free spot keeps the one above.
 */
export function placeLabels(labels: readonly Label[], size: number): Placed[] {
  const taken: Box[] = labels.map(({ x, y }) => ({ x0: x - 3, y0: y - 3, x1: x + 3, y1: y + 3 }))
  return labels.map((label, i) => {
    const tries = spots(label).map(([box, place]) => onPaper(box, place, size))
    const free = tries.find(([box]) => box.y0 >= 0 && box.y1 <= size && taken.every((other, j) => j === i || !overlaps(box, other)))
    const [box, place] = free ?? tries[0]
    taken.push(box)
    return place
  })
}
