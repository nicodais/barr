import { towCamera } from './tow.js'
import { gridCamera } from './grid-camera.js'
import { chaseClearance } from './clearance.js'
import { loadMount } from './load-feedback.js'
import { onboard } from './onboard.js'
import { foothills } from './foothills.js'
import { balance, terrainShade } from './daylight.js'
import { personalBests } from './records.js'
import { sandSea } from './horizon.js'
import { Vector3 } from 'three/webgpu'
import { mobile } from './performance.js'
import { mobileFraming } from './framing.js'
import { sandSound } from './sound.js'
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
const curve = (x) => x * x * (3 - 2 * x)
const blend = (a, b, t) => a + (b - a) * t
export const hours = {
  dawn: 0.128,
  day: 0.41,
  sunset: 0.777,
  dusk: 0.912,
  night: 0,
}
export const style = { time: 'sunset', view: 'sport', intro: true }
export const places = {
  liwa: ['Liwa', 'ليوا', 0],
  badayer: ['Al Badayer', 'البداير', Math.PI * 0.75],
  fossilrock: ['Fossil Rock', 'صخرة الأحافير', (Math.PI * 11) / 6],
  lahbab: ['Lahbab', 'لهباب', (Math.PI * 4) / 3],
}
export const tr = (a, b) => (document.documentElement.lang === 'ar' ? b : a)
export function save(key, value) {
  style[key] = value
  try {
    localStorage.setItem('shamal.drive.' + key, JSON.stringify(value))
  } catch {}
}
export const cameras = ['sport', 'wide', 'low', 'bonnet', 'cockpit']
for (const key of Object.keys(style)) {
  try {
    const v = JSON.parse(localStorage.getItem('shamal.drive.' + key))
    if (
      key === 'time'
        ? Object.hasOwn(hours, v)
        : key === 'view'
          ? cameras.includes(v)
          : typeof v === 'boolean'
    )
      style[key] = v
  } catch {}
}

// Two windward ramps and their falling slip faces are part of the shared
// height function. Tyres, colliders, the camera and scenery follow the sand.
const face = [
  [-25, 148, 0.5],
  [-6, 157.4, 0.14],
  [0, 157.9, 0],
  [16, 155.2, -0.28],
  [38, 149.9, -0.05],
  [55, 151.5, 0.17],
  [63, 151.3, -0.3],
  [80, 144.8, -0.39],
  [100, 137.9, -0.32],
  [124, 129.6, -0.36],
  [145, 123.8, -0.1],
  [162, 124.4, 0.115],
  [171, 123.5, -0.34],
  [201, 109.4, -0.48],
  [228, 96, -0.46],
  [264, 80, -0.42],
  [300, 66, -0.28],
  [343, 48, -0.34],
  [396, 35, -0.11],
]
// A crescent of slip faces around the runout. The lower west saddle
// provides an exit, the higher east wall carries a drift around the bowl.
function bowl(x, z, base) {
  if (z < -22 || z > 365 || x < -90 || x > 575) return base
  const u = (x - 224) / 260
  if (Math.abs(u) >= 1.2) return base
  const sweep =
    (1 - curve(clamp((Math.abs(u) - 0.71) / 0.49))) *
    curve(clamp((x * x + z * z - 4900) / 14700))
  const ridge =
    199 - 115 * u * u + 25 * Math.sin(u * 4) + 11 * Math.sin(u * 7 + 0.24)
  const saddle = 1 - 0.79 * Math.exp(-((u + 0.25) ** 2) * 23)
  const height = 52 * saddle + 9 * Math.sin(6 * u - 0.8) + 9
  const t = z - ridge
  const flank = (s, w) => (Math.abs(s) < w ? curve(1 - Math.abs(s) / w) : 0)
  const shape = flank(t, t < 0 ? 128 : 94)
  const shoulder = flank(t + 70 + 30 * Math.sin(9 * u), 98)
  const apron = curve(clamp((z + 22) / 100))
  return base + sweep * apron * (height * shape + 14 * shoulder)
}
// The salt pan is below the crescent. Leave it exposed at the toe,
// then let the original soil show through thinner wind deposits.
export function bowlCover(x, z) {
  return 0.79 * curve(clamp((bowl(x, z, 0) - 1.5) / 37))
}
export function lip(x, z, base) {
  if (z > -22) base = bowl(x, z, base)
  const side = x - 235,
    d = z + 345
  if (Math.abs(side) >= 66 || d <= -25 || d >= 396) return base
  const wing = curve(clamp((Math.abs(side) - 7) / 59))
  const weight =
    (1 - wing) * curve(clamp((d + 25) / 22)) * curve(clamp((396 - d) / 96))
  const along = clamp(
    d + wing * (side * Math.sin(d * 0.032) * 0.32 + 8),
    -25,
    396,
  )
  let i = 1
  while (face[i][0] < along) i++
  const [a, y0, m0] = face[i - 1],
    [b, y1, m1] = face[i]
  const t = (along - a) / (b - a),
    u = 1 - t
  const y = blend(y0, y1, curve(t)) + (b - a) * t * u * (u * m0 - t * m1)
  const camber = 0.0055 * side * side * Math.sin(0.035 * d - 1.1)
  return blend(base, y + camber, weight)
}
export function sunlight(g, extend = foothills(g, undefined, mobile)) {
  const time = g.timeOfDay,
    evaluate = g.rig.update.bind(g.rig)
  // Low sun lights the ground behind the car. A weak, broad return from
  // that side keeps the back of a vehicle readable against the horizon.
  const bounce = g.rig.sun.clone()
  bounce.name = 'Indirect sand bounce'
  bounce.castShadow = false
  bounce.intensity = 0
  bounce.color.setHex(0xffe1bd)
  g.rig.scene.add(bounce, bounce.target)
  const relief = terrainShade(g, mobile)
  const far = sandSea(g.rig, g.tier === 'low')
  if (!(g.lap?.course.stageId >= 0)) {
    time.time = hours[style.time]
    time.evaluate()
  }
  g.rig.update = (t, dir, pos, eye, prepareField) => {
    if (t.night > 0.36) g.starlight?.()
    const region = places[g.settings.region]
    if (region && !g.lap) {
      // Rotate the complete daylight rig with each starting line. Plunge
      // into low backlight in the evening, cool side light at dawn.
      const a = t.azimuth + (g.karak?.route ? 0.691 : region[2] + 0.82)
      const cos = Math.cos(t.elevation)
      dir.set(Math.sin(a) * cos, Math.sin(t.elevation), Math.cos(a) * cos)
    }
    evaluate(t, dir, pos, eye)
    balance(g.rig, t, dir)
    // The light rig is refreshed by the base before each colour grade.
    // Preserve the white balance of paint and signage at night.
    const warmth = (1 - t.night) * clamp(1 - dir.y * 1.63)
    if (g.settings.region === 'lahbab') g.rig.fog.color.g *= 1 - 0.05 * warmth
    if (g.settings.region === 'badayer')
      g.rig.hemi.groundColor.b *= 1 - 0.08 * warmth
    if (g.settings.region === 'fossilrock')
      g.rig.fog.color.b *= 1 + 0.068 * warmth
    if (g.settings.region === 'liwa') g.rig.fog.color.r *= 1 + 0.024 * warmth
    extend(t, pos)
    prepareField?.()
    if (g.karak?.route) {
      g.rig.hemi.intensity *= 1.15
      g.rig.renderer.toneMappingExposure *= 1.045
    }
    bounce.position.set(-dir.x, 0.11, -dir.z)
    bounce.intensity =
      (1 - t.night) *
      (0.19 + 0.5 * clamp(1 - Math.abs(dir.y) * 1.92)) *
      (1 - 0.68 * t.haze)
    relief(dir, pos, t.haze)
    far(dir, eye, t.haze)
  }
}

function controls(g) {
  const panel = g.menu.element
  const group = document.createElement('div')
  group.className = 'view-select'
  const header = document.createElement('div')
  header.textContent = tr('Camera', 'الكاميرا')
  header.className = 'menu-label'
  const tray = document.createElement('div')
  tray.className = 'menu-chips'
  function sync() {
    buttons.forEach((b, i) =>
      b.setAttribute(
        'aria-pressed',
        String(i === cameras.length ? style.intro : style.view === cameras[i]),
      ),
    )
  }
  const buttons = [
    tr('Chase', 'مطاردة'),
    tr('Horizon', 'الأفق'),
    tr('Low', 'منخفضة'),
    tr('Onboard', 'على المركبة'),
    tr('Cockpit', 'المقصورة'),
    tr('Opening shot', 'اللقطة الافتتاحية'),
  ].map((s, i) => {
    const b = document.createElement('button')
    b.textContent = s
    b.onclick = () => {
      save(
        i === cameras.length ? 'intro' : 'view',
        i === cameras.length ? !style.intro : cameras[i],
      )
      sync()
    }
    tray.append(b)
    return b
  })
  sync()
  group.append(header, tray)
  panel.querySelector('.pause-primary').parentElement.after(group)
  window.addEventListener('keydown', (e) => {
    if (
      e.repeat ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.code !== 'KeyV' ||
      g.choosing ||
      g.photo.active ||
      g.menu.isOpen ||
      g.paused ||
      g.garage.visible
    )
      return
    save('view', cameras[(cameras.indexOf(style.view) + 1) % cameras.length])
    sync()
  })
}

export function direct(g, ground) {
  const startView = gridCamera(g, ground)
  const ride = onboard(g, ground)
  const rescue = towCamera(g, ground)
  const mount = loadMount()
  const clearView = chaseClearance(g, window.Desert.sim)
  const fit = mobileFraming(g),
    sound = sandSound(g)
  const temp = new Vector3(),
    target = new Vector3(),
    previous = new Vector3()
  let begin = null,
    elapsed = 0,
    sweep = 0,
    kick = 0,
    impactClock = 0,
    bank = 0,
    reveal = 0,
    vertical = 0
  const caption = document.createElement('div')
  caption.className = 'arrival'
  caption.setAttribute('aria-hidden', 'true')
  document.getElementById('ui').append(caption)
  controls(g)
  const records = personalBests(g, places, tr)
  const end = () => {
    sweep = 0
    caption.hidden = true
    document.body.classList.remove('fly-in')
  }
  end()
  return (dt, input, landing) => {
    const c = g.chase.camera,
      p = g.renderPos,
      tele = g.vehicle.telemetry,
      region = g.settings.region
    const reduced = g.chase.reducedMotion
    const driving = !g.choosing && !g.photo.active && !g.extreme.destroyed
    if (!driving) {
      g.onboard = false
      end()
      sound(0, 0, true)
      mount(0, null, true)
      if (g.extreme.destroyed && g.wear.towProgress >= 0) {
        rescue(g.wear.towProgress)
        clearView(dt, g.wear.towProgress === 0)
      } else clearView(0, true)
      fit(dt)
      return
    }
    sound(dt, landing, false)
    records(dt)
    if (begin === null || begin !== region) {
      begin = region
      const info = places[region]
      if (
        !reduced &&
        !g.expedition &&
        !g.challenge &&
        !g.karak &&
        !g.lap &&
        style.intro &&
        info
      ) {
        elapsed = 0
        sweep = 1
        caption.replaceChildren()
        const tag = document.createElement('small'),
          title = document.createElement('strong')
        tag.textContent = tr('United Arab Emirates', 'الإمارات العربية المتحدة')
        title.textContent = tr(info[0], info[1])
        caption.append(tag, title)
        caption.hidden = false
        document.body.classList.add('fly-in')
      }
    }
    const jumpCut = previous.distanceToSquared(p) > 225
    previous.copy(p)
    if (jumpCut) {
      kick = vertical = bank = reveal = 0
    }
    if (
      sweep &&
      (!style.intro ||
        Math.abs(g.input.camera.orbit) > 0.05 ||
        input.throttle > 0.03 ||
        input.brake > 0.03 ||
        input.handbrake ||
        Math.abs(input.steer) > 0.09 ||
        g.lap ||
        reduced ||
        (elapsed > 0.05 && jumpCut))
    )
      end()
    const speed = clamp(tele.speedKph / 120),
      yaw = g.chase.yaw + g.chase.userYaw
    const fx = Math.sin(yaw),
      fz = Math.cos(yaw)
    const mounted = style.view === 'bonnet' || style.view === 'cockpit'
    if (mounted && sweep) end()
    const response = mount(
      dt,
      g.vehicle.soil,
      jumpCut || reduced || !!sweep || !!g.karak,
    )
    if (ride(dt, mounted, landing, jumpCut, response)) {
      clearView(0, true)
      return
    }
    if (sweep) {
      elapsed += Math.min(0.075, dt)
      const phase = clamp(elapsed / 3.65)
      sweep = 1 - curve(phase)
      const angle = yaw - (c.aspect < 1 ? 0.72 : 0.995) * sweep
      const dist = (9.8 + 4.7 * sweep) * (c.aspect < 1 ? 1.1 : 1)
      temp.set(
        p.x - dist * Math.sin(angle),
        p.y + 1.98 + 2.14 * sweep,
        p.z - dist * Math.cos(angle),
      )
      temp.y = Math.max(temp.y, ground(temp.x, temp.z) + 1.85)
      c.position.lerp(temp, sweep)
      target.copy(g.chase.lookAt).lerp(temp.set(p.x, p.y + 0.98, p.z), sweep)
      c.lookAt(target)
      caption.style.opacity = String(
        clamp(phase * 7) * clamp((0.83 - phase) * 5),
      )
      if (phase >= 1) end()
    } else {
      const wide = style.view === 'wide',
        low = style.view === 'low'
      const slip = clamp(tele.slipAngle, -0.86, 0.86) * speed
      // A damped camera mount loads up on braking, floats at the apex and
      // compresses on touchdown. Keep the physical wheel forces independent.
      bank = blend(bank, reduced ? 0 : slip, 1 - Math.exp(-5 * dt))
      vertical = blend(
        vertical,
        tele.airborne ? clamp(-tele.verticalSpeed / 12, -1, 1) : 0,
        1 - Math.exp(-6 * dt),
      )
      if (landing > 0.09) {
        kick = landing
        impactClock = 0
      }
      impactClock += dt
      const bump = reduced
        ? 0
        : kick * Math.exp(-10 * impactClock) * Math.sin(impactClock * 26)
      const course = g.karak?.route || g.expedition?.run
      const portrait = mobile && c.aspect < 1
      // See over the roof and across the next crest. Keep the chase lens
      // behind the car when the sport camera moves in during acceleration.
      const rise = course
        ? portrait
          ? 2.25
          : 1.53
        : portrait
          ? 0.91
          : mobile
            ? 0.49
            : 0
      const extra = course
        ? portrait
          ? 2.65
          : 1.58
        : portrait
          ? 1.67
          : mobile
            ? 0.83
            : 0
      const drop = low ? -0.66 : wide ? 1.88 + rise * 0.65 : 0.13 + rise
      const motion = reduced ? 0 : portrait ? 0.68 : mobile ? 0.87 : 1
      // Let the horizon open up over a fast lip, then settle gently
      // into the run-out. Do not pull away during a slow roll or reset.
      const flight =
        tele.airborne && !course && !low && !reduced
          ? clamp((tele.forwardSpeed - 10) / 16) *
            clamp((tele.verticalSpeed + 8) / 7)
          : 0
      reveal = blend(
        reveal,
        flight,
        1 - Math.exp(-dt * (flight > reveal ? 3.4 : 2.65)),
      )
      const soar = motion * reveal
      const chain = motion * clamp(((g.skillLine?.multiplier || 1) - 2) / 2)
      const pull =
        (wide ? 3.0 + extra * 0.53 : low ? -0.73 : extra) -
        motion * response.push +
        soar * 1.25 +
        0.36 * chain
      const lateral = bank * (low ? 0.65 : 1.13) + motion * response.sway
      c.position.x += fz * lateral - fx * pull
      c.position.z += -fx * lateral - fz * pull
      c.position.y += drop + 0.94 * soar - bump * 0.3 - motion * response.drop
      if (low || wide || extra || Math.abs(lateral) > 0.1)
        c.position.y = Math.max(
          c.position.y,
          ground(c.position.x, c.position.z) + (low ? 0.48 : 1.25),
        )
      target.copy(g.chase.lookAt)
      target.y +=
        (wide ? 0.52 : low ? -0.2 : 0) +
        0.16 * soar -
        vertical * (reduced ? 0 : 1.07)
      if (course && !low) {
        // Follow the bend with the eye, without turning the vehicle.
        const line = window.Desert.eventGround.point(course.s + 16)
        const lead = clamp(
          ((line.x - p.x) * fz - (line.z - p.z) * fx) * 0.14,
          -1.5,
          1.5,
        )
        target.x += fz * lead
        target.z -= fx * lead
        target.y += 0.28
      }
      c.lookAt(target)
      c.rotateZ(
        g.chase.bank - bank * 0.042 + bump * 0.012 + response.roll * motion,
      )
    }
    // Apply the WebGPU lens move before fitting the actual screen bounds.
    if (window.Desert.renderer && !mobile && !g.karak?.route)
      c.position.lerp(p, (c.aspect < 1 ? 0.105 : 0.166) * (1 - sweep))
    startView(sweep, style.view)
    clearView(dt, jumpCut)
    fit(dt)
  }
}
