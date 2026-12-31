/** How a medicine looks, as the person who takes it chose: "oval:white", or "capsule:orange:white". The same words as on the phone (ui/Medicine.kt), as family updates carry them. */
export const SHAPES = [['round', 'Round'], ['oval', 'Long'], ['capsule', 'Capsule'], ['gel', 'Soft gel'], ['syrup', 'Syrup'], ['drops', 'Drops'], ['inhaler', 'Inhaler'], ['needle', 'Injection'], ['cream', 'Cream'], ['sachet', 'Powder'], ['patch', 'Patch'], ['jar', 'Bottle']] as const
export type Shape = typeof SHAPES[number][0]
export const TINTS: { [name: string]: string } = { white: '#E6E3F0', yellow: '#FFC93C', orange: '#F5892F', red: '#D93A3F', pink: '#F07FA8', purple: '#7A4FD6', blue: '#2F9BE8', teal: '#17A79F', green: '#2FB97C', brown: '#A0643C' }

/** Until something is chosen it is a bottle, because the papers do not say. An unknown word, perhaps from a newer Medsis, is a bottle too. */
export function readLook(look = ''): { shape: Shape; tint: string; other: string } {
  const [shape, tint = '', other = ''] = look.split(':')
  return { shape: SHAPES.find(([s]) => s === shape)?.[0] ?? 'jar', tint: Object.hasOwn(TINTS, tint) ? tint : '', other: Object.hasOwn(TINTS, other) ? other : '' }
}
export const writeLook = (shape: Shape, tint: string, other: string) => [shape, tint || 'white', ...(shape === 'capsule' ? [other || 'white'] : [])].join(':')
export const isLook = (look: string) => { const l = readLook(look); return look === writeLook(l.shape, l.tint, l.other) }
/** "Metformin 1000 mg" is Metformin on every page. */
export const plainName = (name: string) => name.replace(/ [\d.,]* mg$/, '')
