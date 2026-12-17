/** One true thing about each of the brightest lights; the chart names one at random */
export type Body = { name: string; kind: 'star' | 'planet'; fact: string }

export const BODIES: Body[] = [
  { name: 'Polaris', kind: 'star', fact: 'The North Star sits within a degree of the celestial pole, so it barely moves while the sky wheels around it.' },
  { name: 'Sirius', kind: 'star', fact: 'The brightest star in the night sky is only 8.6 light-years away.' },
  { name: 'Betelgeuse', kind: 'star', fact: 'A red supergiant so wide that, in the Sun’s place, it would swallow the orbit of Mars.' },
  { name: 'Rigel', kind: 'star', fact: 'Orion’s blue foot shines roughly 100,000 times brighter than our Sun.' },
  { name: 'Vega', kind: 'star', fact: 'It was the pole star around 12,000 BC and will be again around AD 13,700.' },
  { name: 'Capella', kind: 'star', fact: 'It looks like one star but is really two pairs of stars circling each other.' },
  { name: 'Arcturus', kind: 'star', fact: 'The brightest star of the northern sky is an old orange giant, 37 light-years away.' },
  { name: 'Aldebaran', kind: 'star', fact: 'The orange eye of the Bull lies about 65 light-years away.' },
  { name: 'Deneb', kind: 'star', fact: 'Among the most distant stars you can see without a telescope, thousands of light-years away.' },
  { name: 'Mizar', kind: 'star', fact: 'In the handle of the Plough, it and tiny Alcor beside it were once used as an eyesight test.' },
  { name: 'Jupiter', kind: 'planet', fact: 'Its Great Red Spot is a storm wider than Earth that telescopes have watched for nearly two centuries.' },
  { name: 'Saturn', kind: 'planet', fact: 'It is less dense than water: it would float, in a bath big enough.' },
  { name: 'Mars', kind: 'planet', fact: 'It looks red because its dust is rich in rusted iron.' },
  { name: 'Venus', kind: 'planet', fact: 'One spin on its axis takes longer than its whole year around the Sun.' },
]

/** A body other than `not`, chosen by `roll` in [0, 1) */
export function pickBody(roll: number, not = ''): Body {
  const pool = BODIES.filter((b) => b.name !== not)
  return pool[Math.min(pool.length - 1, Math.floor(roll * pool.length))]
}
