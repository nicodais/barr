import { rivalClearance } from './rival-clearance.js'
import { enginePass } from './engine-pass.js'
import { Group, Vector3 } from 'three/webgpu'
import { readGrid, rivalCar, gridTyre } from './rival-cars.js'
import { medalLines, racePlace, carSample } from './medal-lines.js'
import { raceSand } from './race-sand.js'

const key = 'shamal.sprint.medalRivals'
const smooth = (x) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}
const read = async (name) => {
  const response = await fetch(window.shamalAsset('/field/' + name + '.mesh'))
  if (!response.ok) throw Error('Unavailable race asset: ' + name)
  return response.arrayBuffer()
}

// Only the current region needs to be read. Keep one set of bodies and
// one trail stream across retries, region changes and replay scrubbing.
export function medalRace(g, tr) {
  let wanted
  try {
    wanted = localStorage.getItem(key)
  } catch {}
  let requested =
    wanted === null || wanted === undefined ? null : wanted === 'on'
  let models,
    field,
    root,
    sand,
    lines,
    job,
    active,
    revision = 0,
    loading = false,
    failed = false
  const audio = enginePass(g)
  const samples = Array.from({ length: 3 }, carSample)
  const clear = rivalClearance()
  const cameraToBody = new Vector3(),
    view = new Vector3()
  const cache = new Map()
  const row = document.createElement('label')
  row.className = 'pack-switch'
  const checkbox = document.createElement('input')
  checkbox.type = 'checkbox'
  const text = document.createElement('span')
  const primary = document.createElement('b')
  const hint = document.createElement('small')
  text.append(primary, hint)
  row.append(checkbox, text)
  function show() {
    const selected = choice()
    checkbox.checked = selected
    row.classList.toggle('race-selected', selected)
    document.body.classList.toggle(
      'racing-medals',
      !!active && selected && !failed,
    )
    primary.textContent = tr('Race medal rivals', 'نافس على الميداليات')
    hint.textContent = failed
      ? tr(
          'Rivals unavailable. Retry or drive solo.',
          'تعذّر تحميل المنافسين. حاول مجددًا أو قد بمفردك.',
        )
      : tr(
          'Rivals are solid. Leave room to overtake.',
          'يمكنك الاصطدام بالمنافسين. اترك مساحة للتجاوز.',
        )
  }
  function choice() {
    return requested ?? (window.Desert.ghosts() && !active?.previous)
  }
  function hide() {
    if (root) root.visible = false
    audio.stop()
  }
  function modelsForRace() {
    if (!models) {
      models = read('grid')
        .then((raw) => {
          const grid = readGrid(raw)
          const tyres = gridTyre()
          const group = new Group()
          group.name = 'Medal rivals'
          const cars = grid.map((spec, i) => rivalCar(spec, i, tyres))
          for (const car of cars) group.add(car.root)
          sand = raceSand(g, group)
          group.visible = false
          g.rig.scene.add(group)
          root = group
          return cars
        })
        .catch((e) => {
          models = null
          throw e
        })
    }
    return models
  }
  function prepare(run) {
    g.carContacts?.clear()
    active = run
    // Decide once per session so a new record never changes the opponent
    // when Retry is pressed. Existing time-trial players keep their ghost.
    if (run && requested === null) requested = choice()
    const token = ++revision
    lines = null
    loading = false
    failed = false
    hide()
    show()
    if (!active || !choice()) return
    const course = active.course
    if (!cache.has(course)) {
      const route = read('race-' + course.id)
        .then((raw) => medalLines(raw, course))
        .catch((e) => {
          cache.delete(course)
          throw e
        })
      cache.set(course, route)
    }
    loading = true
    job = Promise.all([modelsForRace(), cache.get(course)])
      .then(([cars, runs]) => {
        if (token !== revision) return
        field = cars
        lines = runs
        loading = false
      })
      .catch((e) => {
        if (token !== revision) return
        loading = false
        failed = true
        console.warn('Medal run unavailable', e)
        show()
      })
  }
  checkbox.onchange = () => {
    requested = checkbox.checked
    try {
      localStorage.setItem(key, requested ? 'on' : 'off')
    } catch {}
    prepare(active)
  }
  function draw(clock = active?.clock, player = g.renderPos, opening = false) {
    if (!lines || !active || (g.choosing && !opening) || clock == null) {
      hide()
      return 0
    }
    const cam = g.chase.camera
    cam.getWorldDirection(view)
    clear.begin(cam, player, g.renderQuat, g.settings.vehicle.body)
    root.visible = true
    sand.begin()
    for (let i = 0; i < 3; i++) {
      const line = lines[i],
        car = field[i]
      const p = line.sample(clock, samples[i])
      if (!opening) g.carContacts?.render(i, clock, p)
      const d = player.distanceTo(p.position)
      const eye = cameraToBody.subVectors(p.position, cam.position)
      const near = eye.length()
      // Keep a rival visible at bumper contact. Only soften a car that
      // blocks the chase lens or gets too close to the camera itself.
      const fade =
        clear.visibility(player, p, i, true) *
        smooth((near - 1.9) / 1.1) *
        smooth((127 - d) / 49) *
        smooth((line.duration - clock + 0.12) / 0.15)
      const visible = fade > 0.04 && eye.dot(view) > -3
      if (!visible) {
        car.root.visible = false
        continue
      }
      sand.build(line, clock, p, fade, i, d)
      car.update(p, fade, g.timeOfDay.state.night)
    }
    sand.finish()
    if (!opening) audio.update(samples, clock, active)
    return racePlace(active, player, samples)
  }
  return {
    row,
    show,
    prepare,
    draw,
    hide,
    audio,
    samples,
    get root() {
      return root
    },
    get lines() {
      return lines
    },
    get loading() {
      return loading
    },
    get ready() {
      return job
    },
    get racing() {
      return !!lines
    },
    get on() {
      return choice()
    },
  }
}
