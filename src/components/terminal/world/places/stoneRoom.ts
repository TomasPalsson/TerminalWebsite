/**
 * The keeper's room behind the lit pane, painted in light: it slides behind the glass as you walk past, the curtain
 * and the frost on the glass do not. `away` runs from the eye to the glass in the window's own space (it looks out
 * along +z); `uv` is the place on the pane.
 */
export const ROOM = /* glsl */ `
  float roomBox(vec2 p, vec2 middle, vec2 half_) {
    vec2 d = abs(p - middle) - half_;
    return 1.0 - smoothstep(0.0, 0.02, max(d.x, d.y));
  }
  vec3 stoneRoom(vec2 uv, vec3 away) {
    // The far wall, most of a window's width behind the glass
    vec2 q = uv - 0.5 + away.xy / max(-away.z, 0.25) * 0.7;
    vec2 lamp = q - vec2(-0.2, -0.02);
    vec3 wall = vec3(0.56, 0.52, 0.4) * (0.35 + 0.85 * exp(-dot(lamp, lamp) * 2.4));
    // Boards up the wall, a rail of pegs with an oilskin on it, a shelf of log books, a chart in its frame
    wall *= 0.88 + 0.12 * step(0.1, fract(q.x * 6.0));
    wall *= 1.0 - 0.7 * smoothstep(0.52, 0.58, q.y);
    float things = roomBox(q, vec2(0.38, 0.24), vec2(0.3, 0.012)) + roomBox(q, vec2(0.36, 0.3), vec2(0.2, 0.05)) * step(0.25, fract(q.x * 17.0));
    things += roomBox(q, vec2(0.62, -0.02), vec2(0.07, 0.2)) + roomBox(q, vec2(-0.62, 0.12), vec2(0.16, 0.12)) * 0.6;
    // The table the lamp stands on, and the lamp's foot
    things += roomBox(q, vec2(-0.2, -0.5), vec2(0.45, 0.24)) + roomBox(q, vec2(-0.2, -0.2), vec2(0.035, 0.07));
    wall *= 1.0 - 0.8 * min(things, 1.0);
    // The flame in its glass, and the stove's door glowing low in the corner
    wall += vec3(1.3, 1.05, 0.7) * exp(-dot(lamp * vec2(1.0, 0.65), lamp * vec2(1.0, 0.65)) * 110.0);
    wall += vec3(1.1, 0.35, 0.08) * roomBox(q, vec2(0.6, -0.42), vec2(0.05, 0.035));
    // A half curtain on a wire across the lower panes, lit through
    float fold = 0.5 + 0.5 * sin(uv.x * 46.0 + sin(uv.y * 9.0) * 1.5);
    float cloth = smoothstep(0.44, 0.42, uv.y + 0.012 * sin(uv.x * 46.0));
    vec3 seen = mix(wall, vec3(0.72, 0.6, 0.44) * (0.4 + 0.35 * fold), cloth * 0.9);
    // Frost creeping in from the corners of the glass
    vec2 corner = abs(uv - 0.5) * 2.0;
    float grain = sin(uv.x * 71.0 + sin(uv.y * 43.0) * 2.0) * sin(uv.y * 67.0 + sin(uv.x * 37.0) * 2.0);
    float frost = smoothstep(1.05, 1.5, corner.x * corner.x + corner.y * corner.y + grain * 0.14 + (0.5 - uv.y) * 0.4);
    return mix(seen, vec3(0.42, 0.47, 0.55) * (0.6 + 0.4 * grain), frost * 0.85) * vec3(3.4, 2.1, 1.0);
  }
`
