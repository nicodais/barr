import { seatConvoy, trafficHeight } from './convoy-ground.js'
import { carContacts } from './car-contacts.js'
import { duneRidge } from './dune-ridges.js'
import { desertField, returnPoint, updateBoundary } from './gameplay/world.js'
import { sculptedHills } from './sculpted-hills.js'
import {
  landmarkContacts,
  sceneryResponse,
  syncTraffic,
} from './scenery-contacts.js'
import { tune, earnDistance, garage } from './club.js'
import { sandRecovery } from './sand-recovery.js'
import { driverTip, driveFlags } from './driver-language.js'
import { starlight, emptySky } from './night.js'
import { windowView, compatGlass } from './window-view.js'
import { forge } from './forge.js'
import { skin } from './panels.js'
import { frameHistory } from './frame-history.js'
import { sustainGrip } from './load-feedback.js'
import { streamScenery } from './scatter-stream.js'
import { sandFilm } from './silt.js'
import { lastingTrails } from './trails.js'
import { sidewalls } from './sidewall.js'
import { stitch } from './stitch.js'
import { heights, sampleTile, approach, sameTiles, launchStrip } from './approach.js'
import { wakeLight } from './wake-light.js'
import { compatibilityDust } from './soft-dust.js'
import { challengeDrive } from './challenge-drive.js'
import { photograph } from './frame-copy.js'
import { highlights } from './highlights.js'
import { skillLines } from './line-ui.js'
import { brakeLight } from './brake-light.js'
import { massif } from './massif.js'
import { silhouette } from './silhouette.js'
import { enableSoil } from './soil.js'
import { prepareDrive } from './drive-start.js'
import { sandFans } from './roost.js'
import { oasis } from './oasis.js'
import { foothills } from './foothills.js'
import { headlights } from './shafts.js'
import { sandLight } from './sand-light.js'
import { hasTouch } from './touch-layout.js'
import { controls, pedalGear } from './driving.js'
import { karakMode } from './karak.js'
import { deliveryDistrict } from './delivery.js'
import { vehicleWear } from './vehicle-wear.js'
import { dayRig, traffic } from './compact.js'
import {
  mobile,
  autoTier,
  desktopTier,
  safeGraphics,
  resizeRenderer,
  renderSize,
  resizeScan,
  limited,
  grainCapacity,
  profile,
  renderBudget,
  pacer,
  resizeMap,
} from './performance.js'
import { contactTexel, park, tile, localTracks } from './stream.js'
import { discoveries } from './finds.js'
import { batchLandmark, disposeRegion } from './landmark-batch.js'
import { site } from './sites.js'
import { landmarks } from './landmarks.js'
import { spindrift } from './spindrift.js'
import { fitPatch, samplePatch, compactGrid, patchCenter } from './patch.js'
import { sandRows, stageDrivingMaps } from './sand-rows.js'
import { contactPatches, treadLayer, trackStepper } from './treads.js'
import { bedPhysics } from './transport.js'
import { cockpit } from './cabin.js'
import {
  direct,
  lip,
  bowlCover,
  sunlight,
  tr,
  places,
  style,
} from './experience.js'
import { home } from './home.js'
import { minimap } from './minimap.js'
import { discoveryCard, saveDiscoveries } from './discovery.js'
import { sharjah } from './sharjah-layout.js'
import { adaptCompass } from './framing.js'
import { terrainAssets, fieldAssets } from './field.js'
import { animalMesh } from './launch-assets.js'
import {
  lineUp,
  prepareSun,
  paintTurn,
  submitted,
  scenerySamples,
  regionSamples,
  outcropSamples,
  readyLayouts,
  primeBuffers,
  whileLoading,
} from './grid-start.js'
import { signage, circuitProps } from './paddock.js'
import { journey } from './journey.js'
import { rimFor } from './passport.js'
import { customise } from './vehicles.js'
import { visibility } from './visibility.js'
import { lens, compatLens } from './lens.js'
import { sandFX } from './spray.js'
import { queueGrains } from './grain-ranges.js'
import { coachwork } from './coachwork.js'
import { bindSand } from './sand-channels.js'
import { sandAlias } from './native-sand.js'
import { fitSand, duneMaps } from './sand.js'
import { skyLight, reflection, readSky, skyPlate } from './sky.js'
import { cliffs, landscape } from './world.js'
import * as THREE from 'three/webgpu'

const gate = pacer(mobile)
const budget = renderBudget(mobile)
const diagnosticMode = new URLSearchParams(location.search).get('perf') === '1'
const historyMeter = diagnosticMode || mobile ? frameHistory() : null
const state = {
  sandAlias,
  bindSand,
  queueGrains,
  grainCapacity,
  driverTip,
  pedalGear,
  driveFlags,
  historyMeter,
  performanceNote(label, parts) {
    const g = activeGame
    if (!historyMeter || !g) return parts
    const canvas = g.rig.renderer.domElement
    const summary = historyMeter.read()
    // The legacy watchdog's fps counter is idle on touch devices.
    // Replace it with measured driving intervals, including on WebGPU
    // where the renderer resets its draw counter before the menu opens.
    const note = [label, canvas.width + ' × ' + canvas.height]
    if (summary && (summary.span >= 1000 || diagnosticMode)) {
      note.push(
        (summary.fps < 10 ? summary.fps.toFixed(1) : Math.round(summary.fps)) +
          ' fps',
      )
      if (diagnosticMode) note.push('P95 ' + Math.round(summary.p95) + ' ms')
    }
    return note
  },

  streamScenery,
  duneRidge,
  desertField,
  returnPoint,
  updateBoundary,
  sculptedHills,
  sustainGrip,
  photograph,
  hasTouch,
  readSky,
  skyPlate,
  emptySky,
  heights,
  stitch,
  sampleTile,
  approach,
  sameTiles,
  fitPatch,
  samplePatch,
  patchCenter,
  patchSize: mobile ? compactGrid.length : 193,
  massif,
  skin,
  wadi: null,
  get eventGround() {
    return this.wadi
  },
  tune,
  buildVehicle(vehicle, fn) {
    const plate = garage(vehicle.body).plate
    state.rim = rimFor(vehicle.body)
    const segments = [
      'abcdef',
      'bc',
      'abdeg',
      'abcdg',
      'bcfg',
      'acdfg',
      'acdefg',
      'abc',
      'abcdefg',
      'abcdfg',
    ]
    if (plate) state.playerPlate = Array.from(plate, (x) => segments[+x])
    try {
      return fn()
    } finally {
      state.playerPlate = null
      state.rim = null
    }
  },
  setup(settings) {
    if (state.selected) settings.vehicle.body = state.selected
    if (mobile || limited) state.ultra = false
  },
  mobile,
  autoTier,
  desktopTier,
  safeGraphics,
  resizeRenderer,
  renderSize,
  resizeScan,
  limited,
  profile,
  drawingRatio: (w, h, r) => budget.ratio(activeGame, w, h, r),
  frameBudget: (g, dt) => budget.sample(g, dt, document.hidden),
  timing: budget.stats,
  resizeMap,
  traffic,
  dayRig,
  next: gate.next,
  contactTexel,
  park,
  tile,
  lip,
  bowlCover,
  home,
  trimFoliage: window.matchMedia('(pointer: coarse), (max-width: 900px)')
    .matches,
  renderer: null,
  environment: { update() {}, dispose() {} },
  rimFor,
  forge(style) {
    return forge(state.rim || style)
  },
  customise,
  signage,
  circuitProps,
  landmarks,
  sharjah,
  deliveryDistrict: (region) => deliveryDistrict(region, state.delivery),
  saveDiscoveries,
  site,
  batchLandmark,
  disposeRegion,
  landmarkContacts,
  syncTraffic,
  seatConvoy: (p) => activeGame && seatConvoy(activeGame, p),
  trafficHeight: (x, z) => activeGame && trafficHeight(activeGame, x, z),
  discoveries,
  field() {},
  ruts() {},
  drift() {},
  frameCamera() {},
  prime,
  paintTurn,
  opening,
  animalMesh,
  core: () => staging.begin(),
  startMaps(renderer, cache) {
    if (!staging.maps)
      staging.maps = watch(duneMaps(state.map, renderer, cache))
  },
  prepare,
  attach,
  draw,
  recover,
}
window.Desert = state
try {
  state.ultra =
    !mobile && !limited && localStorage.getItem('shamal.ultra') === '1'
} catch {}
const compat =
  limited ||
  new URLSearchParams(location.search).get('graphics') === 'compat' ||
  location.hash === '#compat'
const phone = mobile
let render,
  activeGame,
  started = false,
  recovering = false
function recover(error, webgl = false) {
  if (!webgl && (compat || !state.renderer)) return false
  if (!recovering) {
    recovering = true
    const restart = () => {
      const dest = new URL(location.href)
      if (['https:', 'http:'].includes(dest.protocol)) {
        dest.searchParams.set('graphics', 'safe')
        location.replace(dest.href)
      } else {
        location.hash = 'safe'
        location.reload()
      }
    }
    // Automatic fallback is safe during startup. Once driving, explain the
    // interruption and let the driver choose when to leave this run.
    if (!started && !safeGraphics) {
      console.warn('Switching to the compatibility renderer', error)
      restart()
    } else {
      console.warn('Graphics interrupted', error)
      if (activeGame) {
        activeGame.running = false
        activeGame.audio.setMuted(true)
      }
      const panel = document.createElement('dialog')
      const title = document.createElement('h2'),
        detail = document.createElement('p'),
        action = document.createElement('button')
      title.textContent = tr('Graphics interrupted', 'توقف عرض الرسومات')
      detail.textContent = tr(
        'Low-memory mode uses smaller textures and turns off dynamic shadows. Restarting ends your current run.',
        'يستخدم وضع الذاكرة المنخفضة صوراً أصغر ويوقف الظلال المتحركة. ستنتهي جولتك الحالية عند إعادة التشغيل.',
      )
      action.textContent = tr(
        'Restart in low-memory mode',
        'أعد التشغيل بذاكرة أقل',
      )
      action.onclick = restart
      title.id = 'graphics-recovery-title'
      panel.setAttribute('aria-labelledby', title.id)
      panel.className = 'graphics-recovery'
      panel.addEventListener('cancel', (event) => event.preventDefault())
      panel.append(title, detail, action)
      document.body.append(panel)
      panel.showModal()
    }
  }
  return true
}
// Initiate independent loads together after vehicle selection, without
// blocking the setup UI. Hold rejections for the corresponding fallback.
let staging = {}
function watch(promise) {
  promise.catch(() => {})
  return promise
}
function prime(resolve, engine) {
  const plan = staging
  state.map = resolve
  plan.begin = () => {
    if (plan.core) return plan.core
    plan.core = watch(engine())
    plan.field = watch(fieldAssets())
    plan.reflection = reflection(!state.ultra).catch((err) => {
      console.warn('Sky reflection unavailable', err)
      return null
    })
    resolve('aerial_beach_01', 'normal')
    resolve('rock_wall_08', 'roughness')
    return plan.core
  }
  // Give the setup controls a paint before decoding the shared assets.
  paintTurn().then(() => {
    plan.begin()
  })
}
async function prepare(canvas) {
  // Give Three a chance to restore a transient WebGL context loss without
  // ending the current run. A permanently lost context needs a visible exit.
  let lossTimer
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    if (recovering || lossTimer) return
    state.contextLost = true
    lossTimer = setTimeout(() => recover('WebGL context lost', true), 5000)
  })
  canvas.addEventListener('webglcontextrestored', () => {
    clearTimeout(lossTimer)
    lossTimer = null
    state.contextLost = false
    if (activeGame) activeGame.lastTime = performance.now()
  })
  if (!navigator.gpu || compat) return
  try {
    if (
      !(await navigator.gpu.requestAdapter({
        powerPreference: 'high-performance',
      }))
    )
      return
    const renderer = new THREE.WebGPURenderer({
      canvas,
      antialias: false,
      // The scene renders into its own depth-tested target. The canvas
      // receives only the full-screen output pass.
      depth: false,
      powerPreference: 'high-performance',
    })
    state.renderer = renderer
    await renderer.init()
    if (!renderer.backend.isWebGPUBackend) throw Error('WebGPU unavailable')
    const { device } = renderer.backend
    device.lost.then((reason) => {
      if (reason.reason !== 'destroyed') recover(reason)
    })
    device.addEventListener('uncapturederror', (event) => {
      console.error('Graphics validation:', event.error.message)
      recover(event.error)
    })
  } catch (err) {
    if (!recover(err)) console.warn('WebGPU startup failed', err)
  }
}
async function attach(game) {
  window.ShamalStart?.progress('Preparing the desert', 'تجهيز الصحراء')
  activeGame = game
  game.scenerySim = state.sim
  game.vehicle.body.enableCcd(true)
  if (!mobile && !limited) {
    const row = game.menu.qualityRow,
      b = document.createElement('button')
    b.className = 'summit-ultra'
    b.type = 'button'
    b.textContent = tr(
      'Ultra  ·  Long range & fine shadows',
      'فائقة  ·  مدى بعيد وظلال دقيقة',
    )
    row.after(b)
    const set = (on) => {
      state.ultra = on
      b.setAttribute('aria-pressed', String(on))
      try {
        localStorage.setItem('shamal.ultra', on ? '1' : '0')
      } catch {}
    }
    set(!!state.ultra)
    b.onclick = () => {
      if (state.ultra) {
        set(false)
        game.applyQuality('high')
      } else {
        row.lastElementChild.click()
        set(true)
        game.applyQuality('high')
      }
    }
    row.addEventListener('click', () => set(false), true)
  }
  starlight(game)
  game.wakeLight = wakeLight(game)
  game.glass = windowView(mobile ? 144 : 256)
  const dashboard = cockpit(game, style)
  const glass = () => {
    dashboard()
    game.glass.update(game.renderPos, game.sunDir)
  }
  if (state.karakMode) game.karak = karakMode(game)
  game.wear = vehicleWear(game, tr)
  state.frameCamera = direct(game, state.ground)
  // Let the existing instrument grid grow with alerts and objectives.
  // Keeping captions in the same flow also covers older phone browsers.
  if (hasTouch) game.instruments.parentElement.append(game.firstRun.element)
  controls(game, hasTouch)
  game.lines = skillLines(game, tr)
  game.highlights = highlights(game, places, tr)
  const earn = earnDistance(game)
  game.challenge = challengeDrive(game, state.challenge, places, tr)
  const trackJourney = journey(game, tr)
  game.eventUpdate = (dt) => {
    earn(dt)
    trackJourney(dt)
    game.challenge?.draw(dt)
  }
  game.applyBodyTuning()
  adaptCompass(game)
  game.minimap = minimap(game, hasTouch, tr)
  discoveryCard(game, hasTouch)
  localTracks(game.terrain.surface)
  enableSoil(game.vehicle, game.terrain.surface)
  const bed = game.terrain.surface
  if (mobile) bed.tiles = game.terrain.chunks
  const coat = sandFilm(game)
  coat(0)
  const tread = (bed.tread = treadLayer(game.terrain.sand, mobile))
  if (mobile) sandRows(game.rig.renderer, bed, tread)
  const cut = trackStepper(
    game,
    bed,
    bedPhysics(bed),
    contactPatches(game, game.terrain.surface, tread),
  )
  game.carContacts = carContacts(game)
  const checkExit = sandRecovery(game)
  const collide = (game.sceneryResponse = sceneryResponse(game))
  state.ruts = (dt, input, hard) => {
    game.carContacts.before(dt)
    collide(dt)
    checkExit(dt, input)
    cut(dt, input, hard)
    coat(dt)
  }
  lastingTrails(game)
  sandFans(game, mobile, !!state.renderer)
  // Slumps now move on the contact grid and share the surface stream.
  game.avalanche.points.visible = false
  game.avalanche.update = () => {}
  const veil = spindrift(game, !!state.renderer)
  state.drift = (dt, input, landing) => {
    tread.dress(game)
    veil(dt, input, landing)
  }
  const r = state.renderer
  document.documentElement.dataset.graphics = r ? 'webgpu' : 'webgl'
  const label = game.menu.qualityRow.parentElement.querySelector('.menu-label')
  const badge = document.createElement('span')
  badge.className = 'api-badge'
  badge.textContent = safeGraphics
    ? tr('Low memory', 'ذاكرة منخفضة')
    : r
      ? 'WebGPU'
      : 'WebGL 2'
  label?.append(badge)
  const { maps: ready, reflection: reflected, field: assets } = staging
  staging = {}
  const rocks = r && watch(cliffs())
  const pool = oasis(game, !!r, phone)
  // Let the terrain queue fill gaps at the edge of the visible desert
  // while models and textures decode. The lighting pass reuses this ring.
  const extend = mobile ? foothills(game, undefined, true) : undefined
  // The field library is still installing the scatter meshes. Build
  // terrain only until the final camera position and materials are ready.
  const survey = startSurvey(game)
  const duringAssets = (work) => {
    if (!mobile) return work
    survey?.(4)
    prepareSun(game.terrain)
    return whileLoading({ terrain: game.terrain }, work, true, survey)
  }
  try {
    const field = await duringAssets(terrainAssets(game, state.sim, assets))
    state.field = () => {
      pool.sync()
      field()
    }
  } catch (error) {
    console.error('Unable to load field kit', error)
  }
  const flex = sidewalls(game)
  const cast = silhouette(game),
    tail = brakeLight(game)
  const occlusion = sandLight(game),
    lamps = headlights(game, !!r)
  if (!r) {
    const [, env] = await duringAssets(Promise.all([ready, reflected]))
    game.rig.scene.environment = env
    sunlight(game, extend)
    const visible = visibility(game)
    const present = compatLens(game, phone)
    const dust = compatibilityDust(game)
    const mirror = compatGlass(game)
    if (mobile) stageDrivingMaps(game)
    render = () => {
      glass()
      mirror()
      flex()
      cast()
      occlusion()
      lamps()
      pool()
      tail()
      dust()
      visible(present)
    }
    return
  }
  const { rig } = game
  r.toneMapping = THREE.ACESFilmicToneMapping
  r.toneMappingExposure = 0.88
  r.shadowMap.type = THREE.PCFShadowMap
  // Pair the pinned world lights with the newer WebGPU shader library.
  rig.scene.traverse((o) => {
    if (o.isLight && !r.library.getLightNodeClass(o.constructor)) {
      const node = r.library.getLightNodeClass(THREE[o.type])
      if (node) r.library.addLight(node, o.constructor)
    }
  })
  const [maps, env, stone] = await duringAssets(
    Promise.all([ready, reflected, rocks]),
  )
  // Resolve PMREM before drawing the world. A nested PMREM render in r183
  // changes the lights cache key halfway through the first lit pass and
  // rebuilds most of the vehicle and terrain pipelines on the next frame.
  if (env) {
    const generator = new THREE.PMREMGenerator(r)
    try {
      skyLight(game, generator.fromEquirectangular(env).texture)
    } finally {
      generator.dispose()
      env.dispose()
    }
  } else skyLight(game, null)
  sunlight(game, extend)
  const ground = fitSand(game, maps),
    paint = coachwork(game, maps),
    wake = sandFX(game)
  const world = landscape(game, maps, stone),
    shoot = lens(game, phone),
    visible = visibility(game)
  render = () => {
    glass()
    flex()
    cast()
    occlusion()
    lamps()
    ground()
    paint()
    tail()
    wake()
    world()
    pool()
    visible(shoot)
    gate.submitted(r.backend.device.queue)
  }
}
// On WebKit a fence can settle before a single timer callback. Use a
// short slice at the start of each existing wait, then any idle turns.
function startSurvey(g) {
  if (!mobile) return
  const heading = g.forward.clone().set(0, 0, 1).applyQuaternion(g.curQuat)
  return launchStrip(g.terrain, g.curPos, heading, state.ground)
}
async function opening(g) {
  window.ShamalStart?.progress('Preparing the start', 'تجهيز الانطلاق')
  const paint = paintTurn()
  const survey = startSurvey(g)
  survey?.(4)
  if (mobile) prepareSun(g.terrain)
  await whileLoading({ terrain: g.terrain }, paint, mobile, survey)
  if (mobile) prepareSun(g.terrain)
  lineUp(g, state, style.view)
  survey?.(4)
  const r = g.rig.renderer
  if (!r.isWebGPURenderer) {
    const scene = new THREE.Group()
    // Include the effects hidden until the driver hits the accelerator.
    // Reference the real materials without reparenting any game objects.
    scene.children = [
      g.grains.mesh,
      g.tracks.mesh,
      g.dust.points,
      g.plumes.points,
      g.sandSpray.mesh,
      g.sandSpray.skips,
      // The initial bearing varies. A bird just outside the chase
      // frustum can otherwise trigger compilation on the first turn.
      g.birds.mesh,
      ...[g.camels, g.wildlife]
        .map((herd) => herd?.coat || herd?.group?.children[0])
        .filter(Boolean),
      ...scenerySamples(g),
      ...(mobile ? outcropSamples(g.rig.scene) : []),
    ]
    const previous = r.getRenderTarget()
    try {
      if (r.getContext().getExtension('EXT_color_buffer_float'))
        r.setRenderTarget(g.photo.target)
      const first = r.info.programs.length
      await whileLoading(
        g,
        r.compileAsync(scene, g.chase.camera, g.rig.scene),
        mobile,
        survey,
      )
      if (mobile) readyLayouts(r, first)
    } finally {
      r.setRenderTarget(previous)
    }
  }
  if (mobile && r.isWebGLRenderer)
    primeBuffers(
      [g.grains.mesh, g.tracks.mesh, g.sandSpray.mesh, g.sandSpray.skips],
      () => state.draw(g),
    )
  else state.draw(g)
  const ready = submitted(r)
  survey?.(4)
  if (mobile) prepareDrive(state.sim, g.vehicle.constructor)
  // Rasterise the starting relief and route under the existing GPU wait.
  // No input, physics, navigation progress or event clocks run here.
  if (mobile) g.minimap?.update(0, g.regionPois(), true)
  await whileLoading(g, ready, mobile, survey)
  if (mobile && r.isWebGLRenderer) g.linkRegion = () => linkRegion(g)
}

// Only the material references cross the region change. Compile against
// the real lights and HDR target so Three finds the existing cache entries.
// No hidden objects are drawn, and region changes never await a GPU fence.
function linkRegion(g) {
  const r = g.rig.renderer
  if (state.contextLost) return
  const scene = new THREE.Group()
  scene.children = regionSamples(g)
  if (!scene.children.length) return
  const previous = r.getRenderTarget()
  try {
    if (r.getContext().getExtension('EXT_color_buffer_float'))
      r.setRenderTarget(g.photo.target)
    r.compile(scene, g.chase.camera, g.rig.scene)
  } finally {
    r.setRenderTarget(previous)
  }
}
function draw() {
  if (!recovering && !state.contextLost)
    try {
      render()
      if (!activeGame.choosing) started = true
    } catch (error) {
      if (!recover(error)) throw error
    }
}
