/**
 * Counters that animated components watch from useFrame: bump one and the matching
 * animation plays once (duck hop, cat waking, screen glow pulse). Kept outside React state so
 * a keypress never re-renders the scene tree.
 */
export const reactions = { duck: 0, cat: 0, screen: 0, stove: 0, rack: 0, scope: 0, sky: 0, sip: 0, pour: 0 }
