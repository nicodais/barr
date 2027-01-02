import { gridCamera } from './grid-camera.js'

// The loading overlay stays up until a complete
// chase-camera image has reached the GPU. Never advance the clock to warm
// the scene. In particular, no throttle, split time or cup balance changes.
export function paintTurn() {
  return new Promise((resolve) => {
    let done = false
    function finish() {
      if (done) return
      done = true
      clearTimeout(timeout)
      resolve()
    }
    const timeout = setTimeout(finish, 100)
    requestAnimationFrame(() => requestAnimationFrame(() => finish()))
  })
}

// Timer and message callbacks can be coalesced for a whole frame on
// mobile WebKit. Instead, fit a small slice into each of the two asset
// waits and on either side of the opening paint. The normal horizon
// queue finishes any remaining tiles when the device is under load.
export function prepareSun(terrain, clock = performance) {
  const distant = terrain.distant
  if (!distant?.primeLight) return
  const end = clock.now() + 10
  for (let i = 0; i < 3 && clock.now() < end; i++) {
    if (!distant.primeLight()) break
  }
}

// WebGL compileAsync prepares the shaders but leaves the buffers for
// the first actual draw. Let the existing opening pass initialise them
// with zero indices, before the first wheel spins. Never emit particles.
export function primeBuffers(meshes, draw) {
  const restore = []
  try {
    for (const mesh of meshes) {
      if (mesh.visible) continue
      const range = mesh.geometry.drawRange
      restore.push([mesh, range.count, mesh.frustumCulled])
      mesh.frustumCulled = false
      mesh.visible = true
      range.count = 0
    }
    draw()
  } finally {
    for (const [mesh, count, culled] of restore) {
      mesh.visible = false
      mesh.geometry.drawRange.count = count
      mesh.frustumCulled = culled
    }
  }
}

export function lineUp(g, d, view) {
  const {
    curPos,
    curQuat,
    renderPos,
    renderQuat,
    chase,
    rig,
    timeOfDay,
    terrain,
  } = g
  renderPos.copy(curPos)
  renderQuat.copy(curQuat)
  g.view.root.position.copy(curPos)
  g.view.root.quaternion.copy(curQuat)
  g.view.update(g.vehicle.wheels, 0)
  chase.camera.position.copy(chase.position)
  chase.camera.lookAt(chase.lookAt)
  if (g.sprint?.active) gridCamera(g, d.ground)(0, view)
  chase.camera.updateMatrixWorld()
  g.sprint?.stage(0, true)
  terrain.update(curPos.x, curPos.z)
  g.scatter.update(curPos.x, curPos.z)
  g.courseScenery?.update(0)
  g.birds.update(0, curPos.x, curPos.z)
  if (!g.lap && !d.eventGround) {
    g.wildlife.update(0, curPos.x, curPos.z)
    g.camels.update(0, curPos.x, curPos.z)
  }
  g.headlights.setNight(timeOfDay.state.night)
  terrain.surface.update(0, curPos.x, curPos.z, [], 0, 0, false, 0, 0)
  timeOfDay.sunDirection(g.sunDir)
  // Register outcrop summits after the outer terrain is available, before
  // the first light atlas samples the skyline. Registering them afterwards
  // invalidated the entire 256² atlas on the first driving frame.
  rig.update(timeOfDay.state, g.sunDir, renderPos, chase.camera.position, () =>
    d.field(g),
  )
  if (!g.lap && !d.eventGround) {
    const { night, sunColor, haze } = timeOfDay.state
    g.convoys.update(0, night, chase.camera.position)
    g.dayTraffic.update(0, night, chase.camera.position, sunColor, haze)
  }
  g.forward.set(0, 0, 1).applyQuaternion(curQuat)
  const u = terrain.sand
  u.uHeading.value.set(g.forward.x, g.forward.z).normalize()
  u.uTruck.value.set(
    curPos.x,
    curPos.y,
    curPos.z,
    g.settings.vehicle.body === 'moto' ? 0.26 : 0.92,
  )
  u.uSunDirection.value.copy(g.sunDir)
}

// Prime a few common finishes that first enter view as the player turns.
// Only take a single real mesh per finish from the current region. This
// avoids compiling entire hidden sites or touching their visibility state.
export function scenerySamples(g, compact = false) {
  if (g.lap || !g.worldProps.visible) return []
  const chosen = new Map()
  for (const area of g.worldProps.children) {
    if (!area.visible) continue
    for (const site of area.children) {
      if (compact && site.userData.findBounds) {
        // Duplicated discoveries share a geometry. Prefer an already drawn
        // copy so a zero-count range cannot suppress an on-screen twin.
        const proxy = site.children.at(-1)
        if (!chosen.has('discovery') || (site.visible && proxy.visible))
          chosen.set('discovery', proxy)
      }
      if (!site.userData.landmarkBounds) continue
      for (const mesh of site.children) {
        const key = mesh.userData.finish
        if (!key) continue
        const previous = chosen.get(key)
        if (
          !previous ||
          (compact &&
            mesh.geometry.attributes.position.count <
              previous.geometry.attributes.position.count)
        )
          chosen.set(key, mesh)
      }
    }
  }
  return chosen.values()
}

// Each region has one baked trail ribbon directly under worldProps.
// It shares a WebGL program across maps, like the landmark finishes.
export function regionSamples(g) {
  if (g.lap || !g.worldProps.visible) return []
  const samples = [...scenerySamples(g, true)]
  const trail = g.worldProps.children.find(
    (mesh) => mesh.geometry?.attributes.aAlpha && mesh.material?.uniforms?.uColor,
  )
  if (trail) samples.push(trail)
  return samples
}

// The same weathered stone material covers two WebGL programs. Cliffs
// are ordinary meshes. Scattered outcrops add matrices and instance tint.
// Pick one real sample per layout, even when visibility has culled the
// entire rock field. compileAsync visits these references without drawing.
export function outcropSamples(scene) {
  let cliff, stones
  scene.getObjectByName('Desert fieldwork')?.traverse((mesh) => {
    if (mesh.material?.userData?.fieldSurface !== 'wall') return
    if (!mesh.isInstancedMesh) cliff ??= mesh
    else if (mesh.distantBatch) stones ??= mesh.distantBatch
  })
  return [cliff, stones].filter(Boolean)
}

// Three normally reads uniform and attribute locations at first use.
// Cache the layouts from this compile batch together, before the opening
// draw. Skip links still pending on devices with parallel compilation.
export function readyLayouts(renderer, first) {
  const programs = renderer.info.programs
  for (let i = first; i < programs.length; i++) {
    const entry = programs[i]
    if (entry.isReady?.()) entry.getUniforms?.()
  }
}

// WebGPU includes the lighting and instance buffer layout in the pipeline.
// Compile these finishes in the existing chase pass. A separate compileAsync
// pass can miss those keys, causing the same work to recur on the first turn.
export function prepareScenery(g, draw) {
  const { scene } = g.rig
  // The flock can enter the camera on any early turn, even when its
  // visible instance count on the grid was zero.
  const samples = [g.birds.mesh, ...scenerySamples(g, true)]
  // The near scatter pool can be empty at spawn. Its vertex layout
  // differs from both the distant pool and the large outcrops below.
  const rock = g.scatter?.meshes.rock
  if (rock?.distantRock) samples.push(rock)
  scene.getObjectByName('Desert fieldwork')?.traverse((mesh) => {
    // Close rock and distant rock batches have different vertex layouts.
    // Their first hand-off can be well into the drive.
    if (mesh.distantBatch) samples.push(mesh, mesh.distantBatch)
  })
  const restore = []
  const children = scene.children
  try {
    for (const mesh of samples) {
      let parent = mesh.parent
      while (parent?.visible) parent = parent.parent
      const range = mesh.geometry.drawRange
      restore.push([mesh, mesh.visible, mesh.frustumCulled, range.count])
      // A hidden parent would skip the entire branch. Reference only the
      // sample, without reparenting it or revealing any other geometry.
      if (parent) {
        if (scene.children === children) scene.children = children.slice()
        scene.children.push(mesh)
      }
      if (parent || !mesh.visible) range.count = 0
      mesh.visible = true
      mesh.frustumCulled = false
    }
    return draw()
  } finally {
    scene.children = children
    for (const [mesh, visible, culled, count] of restore) {
      mesh.visible = visible
      mesh.frustumCulled = culled
      mesh.geometry.drawRange.count = count
    }
  }
}

// A nonblocking fence lets the existing loading animation run while the
// driver compiles its first variants and uploads the environment map.
export async function submitted(renderer) {
  const timeout = 5000
  if (renderer.isWebGPURenderer) {
    let timer
    try {
      await Promise.race([
        renderer.backend.device.queue.onSubmittedWorkDone(),
        new Promise((resolve) => {
          timer = setTimeout(resolve, timeout)
        }),
      ])
    } finally {
      clearTimeout(timer)
    }
    return
  }
  const gl = renderer.getContext()
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
  if (!fence) return
  gl.flush()
  const until = performance.now() + timeout
  try {
    while (
      performance.now() < until &&
      !gl.isContextLost() &&
      gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED
    )
      await new Promise((done) => setTimeout(done, 12))
  } finally {
    gl.deleteSync(fence)
  }
}

// Use asset and GPU waits already covered by the launch screen. Queue at most
// one small job at a time, then stop as soon as the fence settles.
// These jobs never step the simulation or start a timer in the game.
export async function whileLoading(g, work, mobile = false, survey) {
  const { terrain, scatter, renderPos } = g
  const distant = terrain.distant
  let scanning = mobile && !!survey
  const waiting = () =>
    scanning ||
    distant?.loading ||
    (mobile && (terrain.pending?.length || scatter?.queue?.length))
  if (!waiting()) return work
  let slice = 0
  let timer, failure
  function prepare() {
    try {
      // Spend idle GPU compile time on the nearest queued terrain and
      // brush first. Do not touch controls, weather, or the physics clock.
      // Alternate with the horizon so a slow device still sees the skyline.
      if (!waiting()) return
      if (scanning) scanning = survey()
      if (mobile && terrain.pending?.length) {
        if (distant?.loading && slice++ % 3 === 2) distant.prefill()
        else {
          terrain.buildNext()
          terrain.updateStats()
        }
      } else if (
        mobile &&
        scatter?.queue?.length &&
        (!distant?.loading || slice++ % 3 === 0)
      ) {
        scatter.update(renderPos.x, renderPos.z)
      } else if (distant?.loading) distant.prefill()
      if (waiting()) timer = setTimeout(prepare, 5)
    } catch (error) {
      failure = error
    }
  }
  timer = setTimeout(prepare, 0)
  try {
    const result = await work
    if (failure) throw failure
    return result
  } finally {
    clearTimeout(timer)
  }
}
