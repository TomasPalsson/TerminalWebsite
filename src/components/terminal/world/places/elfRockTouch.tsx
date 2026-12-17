'use client'

import React, { useMemo } from 'react'
import { MUSHROOMS } from './elfRockPlants'
import type { Spots } from './elfRockBuild'
import { GIFTS, KNOCK_LENGTH, leaveGift, noGift } from './elfRockBehaviour'
import { live } from './elfRockLife'
import { playBell, playCoin, playKnock, playNote } from './elfRockSound'
import { Touchable } from '../../touch/Touchable'

const seconds = () => performance.now() / 1000

type Props = { spots: Spots; gift: number; onGift: (item: number) => void }

/** The five things to touch: the door, the bell, the mushrooms and the flat stone. Hit boxes only; the models are in the village. */
export function ElfRockTouch({ spots, gift, onGift }: Props) {
  const door = useMemo(() => ({ label: 'Little door · knock', act: () => {
        // Not again until the little people have settled
        if (seconds() - live.knockAt < KNOCK_LENGTH) return
        live.knockAt = seconds()
        playKnock()
      },
    }), [])
  const bell = useMemo(() => ({ label: 'Tiny bell · ring', act: () => { live.bellAt = seconds(); playBell() } }), [])
  const notes = useMemo(() => MUSHROOMS.map((m, i) => ({ label: 'Blue mushroom · touch', act: () => { live.pulses[i] = 1; playNote(m.note) } })), [])
  const stone = useMemo(
    () => ({
      label: gift < 0 ? 'Flat stone · leave a gift' : `Flat stone · take back ${GIFTS[gift]}`,
      act: () => {
        const leaving = live.gift.phase === 'none'
        live.gift = leaving ? leaveGift() : noGift
        live.popAt = seconds()
        onGift(leaving ? 0 : -1)
        if (leaving) playCoin()
      },
    }),
    [gift, onGift]
  )
  return (
    <>
      <group position={spots.door} rotation={[0, spots.doorYaw, 0]}>
        <Touchable touch={door} size={[0.36, 0.52, 0.12]} />
      </group>
      <group position={spots.bell} rotation={[0, spots.doorYaw, 0]}>
        <Touchable touch={bell} size={[0.07, 0.09, 0.07]} />
      </group>
      {MUSHROOMS.map((m, i) => (
        <Touchable key={i} touch={notes[i]} at={spots.mushrooms[i]} size={[m.cap * 2.2, m.height + m.cap * 0.9, m.cap * 2.2]} />
      ))}
      <Touchable touch={stone} at={[spots.stone[0], 0.07, spots.stone[2]]} size={[0.55, 0.16, 0.45]} />
    </>
  )
}
