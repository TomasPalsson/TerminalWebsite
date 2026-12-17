/** The farm's light state: whether the lantern is lit, and how much the house has stirred since a knock */
export class FarmLight {
  readonly lantern = { value: 1 }
  readonly stir = { value: 0 }
  readonly flicker = { value: 1 }
  on = true
  private knocked = -10

  toggle() {
    this.on = !this.on
  }

  /** Somebody knocked: a window brightens a moment later, as if a candle were carried across the room */
  knock(now: number) {
    this.knocked = now
  }

  update(t: number, dt: number) {
    this.flicker.value = 0.5 + 0.5 * Math.sin(t * 9.1) * Math.sin(t * 3.7 + 1)
    this.lantern.value += ((this.on ? 1 : 0) - this.lantern.value) * Math.min(1, dt * 7)
    const since = t - this.knocked
    this.stir.value = since > 0.9 && since < 5 ? Math.sin(Math.min(1, (since - 0.9) / 4.1) * Math.PI) : 0
  }

  /** What a real lamp should ask for right now */
  level = () => this.lantern.value * (0.88 + 0.12 * this.flicker.value)
}
