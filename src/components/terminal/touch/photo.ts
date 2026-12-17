import { addAfterEffect } from '@react-three/fiber'
import { playFx } from '../../../utils/roomFx'
import { sceneStore } from '../sceneStore'

let canvas: HTMLCanvasElement | null = null
export const setPhotoCanvas = (el: HTMLCanvasElement | null) => {
  canvas = el
}

const PRINT = { w: 900, h: 700 } as const

/** Cuts the middle of the picture to the shape of a print */
function print(source: HTMLCanvasElement): string {
  const out = document.createElement('canvas')
  out.width = PRINT.w
  out.height = PRINT.h
  const scale = Math.max(PRINT.w / source.width, PRINT.h / source.height)
  const [w, h] = [source.width * scale, source.height * scale]
  out.getContext('2d')!.drawImage(source, (PRINT.w - w) / 2, (PRINT.h - h) / 2, w, h)
  return out.toDataURL('image/jpeg', 0.9)
}

/** Takes a picture of what is on screen */
export function takePhoto() {
  if (sceneStore.getState().sound) playFx('shutter')
  // The canvas only holds its picture until the browser has shown it, so it must be read right after drawing
  const stop = addAfterEffect(() => {
    stop()
    if (canvas) sceneStore.setState({ photo: print(canvas) })
  })
}
