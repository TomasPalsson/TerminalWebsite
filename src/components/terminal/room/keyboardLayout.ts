/** One keycap: where it sits in key units (1 = a letter key), its legend, and the KeyboardEvent.code that presses it */
export type Key = { code: string; label: string; x: number; y: number; w: number; h: number; tone: 'light' | 'dark' | 'accent' }

type Row = [code: string, label: string, width?: number, height?: number][]

const letters = (text: string): Row => [...text].map((c) => [`Key${c}`, c])

const FUNCTION_ROWS: [number, Row][] = [
  [0, [['Escape', 'Esc']]],
  [2, [['F1', 'F1'], ['F2', 'F2'], ['F3', 'F3'], ['F4', 'F4']]],
  [6.5, [['F5', 'F5'], ['F6', 'F6'], ['F7', 'F7'], ['F8', 'F8']]],
  [11, [['F9', 'F9'], ['F10', 'F10'], ['F11', 'F11'], ['F12', 'F12']]],
  [15.4, [['PrintScreen', 'Prt'], ['ScrollLock', 'Scr'], ['Pause', 'Brk']]],
]

const DIGITS: Row = [...'1234567890'].map((d) => [`Digit${d}`, d])

const MAIN_ROWS: Row[] = [
  [['Backquote', '`'], ...DIGITS, ['Minus', '-'], ['Equal', '='], ['Backspace', '⟵', 2]],
  [['Tab', 'Tab', 1.5], ...letters('QWERTYUIOP'), ['BracketLeft', '['], ['BracketRight', ']'], ['Backslash', '\\', 1.5]],
  [['CapsLock', 'Caps', 1.75], ...letters('ASDFGHJKL'), ['Semicolon', ';'], ['Quote', "'"], ['Enter', 'Enter ⏎', 2.25]],
  [['ShiftLeft', 'Shift', 2.25], ...letters('ZXCVBNM'), ['Comma', ','], ['Period', '.'], ['Slash', '/'], ['ShiftRight', 'Shift', 2.75]],
  [['ControlLeft', 'Ctrl', 1.5], ['MetaLeft', '', 1], ['AltLeft', 'Alt', 1.5], ['Space', '', 7], ['AltRight', 'Alt', 1.5], ['MetaRight', '', 1], ['ControlRight', 'Ctrl', 1.5]],
]

const NAV_ROWS: [number, Row][] = [
  [0, [['Insert', 'Ins'], ['Home', 'Hm'], ['PageUp', 'Up']]],
  [1, [['Delete', 'Del'], ['End', 'End'], ['PageDown', 'Dn']]],
]

const PAD_ROWS: Row[] = [
  [['NumLock', 'Num'], ['NumpadDivide', '/'], ['NumpadMultiply', '*'], ['NumpadSubtract', '-']],
  [['Numpad7', '7'], ['Numpad8', '8'], ['Numpad9', '9'], ['NumpadAdd', '+', 1, 2]],
  [['Numpad4', '4'], ['Numpad5', '5'], ['Numpad6', '6']],
  [['Numpad1', '1'], ['Numpad2', '2'], ['Numpad3', '3'], ['NumpadEnter', '⏎', 1, 2]],
  [['Numpad0', '0', 2], ['NumpadDecimal', '.']],
]

/** Width and height of the whole key field, in key units */
export const FIELD = { w: 22.8, h: 6.4 } as const

const LIGHT = /^(Key|Digit|Space|Numpad\d|Numpad(Decimal)$|Comma|Period|Slash|Semicolon|Quote|Bracket|Backslash|Minus|Equal|Backquote|F[5-8]$)/

const place = (row: Row, x: number, y: number): Key[] => {
  let at = x
  return row.map(([code, label, w = 1, h = 1]) => {
    const tone = code === 'Escape' ? 'accent' : LIGHT.test(code) ? 'light' : 'dark'
    const key: Key = { code, label, x: at, y, w, h, tone }
    at += w
    return key
  })
}

/** The 101 keys of a full-size PC keyboard */
export const KEYS: Key[] = [
  ...FUNCTION_ROWS.flatMap(([x, row]) => place(row, x, 0)),
  ...MAIN_ROWS.flatMap((row, i) => place(row, 0, 1.4 + i)),
  ...NAV_ROWS.flatMap(([i, row]) => place(row, 15.4, 1.4 + i)),
  ...place([['ArrowUp', '↑']], 16.4, 4.4),
  ...place([['ArrowLeft', '←'], ['ArrowDown', '↓'], ['ArrowRight', '→']], 15.4, 5.4),
  ...PAD_ROWS.flatMap((row, i) => place(row, 18.8, 1.4 + i)),
]

const byCode = new Map(KEYS.map((key, i) => [key.code, i]))
const byLabel = new Map(KEYS.map((key, i) => [key.label.toLowerCase(), i]))

/** The cap at a point on the key field, in key units */
export const keyAt = (x: number, y: number): Key | undefined => KEYS.find((k) => x >= k.x && x < k.x + k.w && y >= k.y && y < k.y + k.h)

/** What pressing a cap sends, as KeyboardEvent.key */
export function keyValue({ code, label }: Key): string {
  if (code === 'Space') return ' '
  if (code === 'NumpadEnter') return 'Enter'
  return /^[!-~]$/.test(label) ? label.toLowerCase() : code.replace(/(Left|Right)$/, code.startsWith('Arrow') ? '$1' : '')
}

/** Which keycap an event presses; on-screen typing carries no code, so the character decides */
export function keyIndexFor({ code, key }: { code: string; key: string }): number | undefined {
  return byCode.get(code) ?? byCode.get(key) ?? (key === ' ' ? byCode.get('Space') : byLabel.get(key.toLowerCase()))
}
