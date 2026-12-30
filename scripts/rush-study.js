// Use rally-study.py --mode 4 --region delivery --script scripts/rush-study.js
// --order 2 --shots start,idle,climb,arrival,paid,pickup,landing,roll,refill,repair,report,again,shift,wreck
;() => {
  const g = game,
    t = g.vehicle.telemetry
  const assert = (ok, message) => {
    if (!ok) throw Error(message)
  }
  const state = () => g.karak.run
  const ring = () =>
    Math.hypot(g.curPos.x - state().target.x, g.curPos.z - state().target.z)
  const warp = (x, z) => {
    g.placeOnCourse(x, z, 0, 0)
    drive(38)
  }
  const hold = () => {
    const b = document.querySelector('.pedal-go')
    const r = b.getBoundingClientRect()
    assert(r.width > 0, 'Missing throttle')
    g.input.update = controlsUpdate
    // Synthetic touches have no OS pointer capture.
    b.setPointerCapture = () => {}
    b.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        pointerId: 24,
        pointerType: 'touch',
        clientX: r.x + r.width * 0.5,
        clientY: r.y + r.height * 0.5,
      }),
    )
    delete b.setPointerCapture
    return () => {
      b.dispatchEvent(
        new PointerEvent('pointerup', {
          bubbles: true,
          pointerId: 24,
          pointerType: 'touch',
        }),
      )
      g.input.update = () => {}
    }
  }
  let panels
  window.stage = async (name) => {
    const r = state()
    assert(r.delivery, 'Incorrect mode')
    if (name === 'start') {
      assert(r.status === 'ready' && r.left === 60, 'Idle clock')
      assert(g.regionPois().length === 10, 'Missing sites')
      // Check the loaded terrain itself. Use the normal touch pedal
      // below, since 100% synthetic throttle hid an impassable start.
      let rise = 0,
        y = g.groundAt(0, 0)
      const d = Math.hypot(r.target.x, r.target.z)
      for (let m = 1; m < d - 15; m++) {
        const h = g.groundAt((m * r.target.x) / d, (m * r.target.z) / d)
        rise = Math.max(rise, h - y)
        y = h
      }
      const grade = (Math.atan(rise) * 180) / Math.PI
      assert(grade < 34, 'Opening grade ' + grade)
      let stops = 0
      g.worldProps.traverse((m) => {
        if (m.userData.landmarkBounds) stops++
      })
      assert(
        stops >= 10 && g.worldProps.visible && g.landmarkColliders.length >= 6,
        'Missing 3D stops or collisions: ' + stops,
      )
      panels = g.view.root.children[0].children[0].children
        .filter((m) => m.isMesh && m.geometry.attributes.position?.array)
        .map((m) => {
          const p = m.geometry.attributes.position.array
          return { p, rest: p.slice() }
        })
      return {
        target: r.target.id,
        grade: +grade.toFixed(2),
        stops,
        left: r.left,
      }
    } else if (name === 'idle') {
      const hud = document.querySelector('.delivery-hud')
      const monitor = new MutationObserver(() => {})
      monitor.observe(hud, { subtree: true, attributes: true, childList: true })
      drive(60)
      const changes = monitor.takeRecords()
      monitor.disconnect()
      assert(r.status === 'ready' && r.left === 60, 'Start moved while idle')
      assert(!changes.length, 'Idle HUD mutated ' + changes.length + ' times')
      return {
        idleFrames: 60,
        changes: changes.length,
        updated: [...new Set(changes.map((c) => c.attributeName))],
      }
    } else if (name === 'climb') {
      window.release = hold()
      drive(100)
      assert(r.status === 'running', 'Throttle did not launch')
    } else if (name === 'arrival' || name === 'paid') {
      for (
        let i = 0;
        i < 60 * 10 && r.order && ring() > (name === 'arrival' ? 46 : 0);
        i++
      )
        drive(1)
      if (name === 'paid') {
        window.release()
        assert(
          r.delivered === 1 && r.score > 0 && r.target.cafe,
          JSON.stringify([r.event, r.target, g.curPos]),
        )
        assert(
          !document.querySelector('.next-order').hidden,
          'Hidden next order',
        )
        const place = r.next.place
        for (let n = 0; n < 3; n++) {
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyN' }))
          window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyN' }))
          if (!n) assert(r.next.place !== place, 'Keyboard selection failed')
        }
        assert(r.next.place === place, 'Keyboard cycle failed')
        document.querySelector('.next-order').click()
        assert(r.next.place !== place, 'Order selection did not change')
        window.next = r.next.place
      }
    } else if (name === 'pickup' || name === 'refill') {
      const p = r.target
      warp(p.x, p.z)
      assert(r.tea === 1 && r.order, 'Café failed')
      assert(document.querySelector('.next-order').hidden, 'Stale next order')
      if (name === 'pickup') assert(r.target === window.next, 'Wrong order')
    } else if (name === 'landing') {
      warp(0, 20)
      const y = g.curPos.y
      g.vehicle.body.setTranslation({ x: 0, y: y + 7, z: 20 }, true)
      g.vehicle.body.setLinvel({ x: 0, y: -4, z: 0 }, true)
      drive(49)
      assert(
        g.wear.shocks > 0 && r.tea < 1,
        JSON.stringify(['landing', g.wear, r.tea]),
      )
    } else if (name === 'roll') {
      g.vehicle.body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true)
      drive(3)
      assert(!r.tea && g.wear.shell > 0 && r.lost === 1, 'Rollover')
      assert(
        panels.some(({ p, rest }) => p.some((v, i) => v !== rest[i])),
        'No visible damage',
      )
      assert(g.vehicle.driveHealth < 1, 'Power unchanged after shell damage')
    } else if (name === 'repair') {
      drive(12)
      assert(
        g.wear.health === 100 && r.event.type === 'repair',
        'Failed to repair',
      )
      assert(
        panels.every(({ p, rest }) => p.every((v, i) => v === rest[i])),
        'Panels not restored',
      )
      assert(g.vehicle.driveHealth === 1, 'Power not restored')
    } else if (name === 'report') {
      r.left = 0.1
      drive(10)
      assert(
        !g.finish.element.hidden &&
          r.status === 'timeout' &&
          r.caption &&
          r.code.startsWith('K-'),
        'Report',
      )
      assert(
        g.finish.element
          .querySelector('canvas[aria-label]')
          ?.getAttribute('aria-label') === r.caption,
        'No share image',
      )
      assert(
        +localStorage.getItem('shamal.karak.rush.v1.delivery') >= r.score,
        'Best not saved',
      )
      const share = g.finish.element.querySelector('.k-share')
      for (let i = 0; i < 200 && share.disabled; i++)
        await new Promise((done) => setTimeout(done, 50))
      let packet
      Object.defineProperties(navigator, {
        canShare: {
          configurable: true,
          value: ({ files }) => files.length === 1,
        },
        share: {
          configurable: true,
          value: async (data) => {
            packet = data
          },
        },
      })
      share.click()
      assert(
        packet?.text.includes(r.code) &&
          packet.files[0].size > 10000 &&
          packet.files[0].type === 'image/png',
        'No share data',
      )
    } else if (name === 'shift') {
      // A continuous drive through the live world. No teleports, clock
      // overrides or forced results. Steering uses the same reference as
      // the race-line study and has no knowledge of obstacles.
      const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
      let slow = 0,
        longest = 0
      for (
        let i = 0;
        i < 1980 && (r.status === 'running' || r.status === 'ready');
        i++
      ) {
        const target = r.target
        const delta =
          Math.atan2(target.x - g.curPos.x, target.z - g.curPos.z) -
          Math.atan2(g.forward.x, g.forward.z)
        const turn = Math.atan2(Math.sin(delta), Math.cos(delta))
        const steer = clamp(1.76 * turn - 0.23 * (t.yawRate || 0), -1, 1)
        const limit = Math.max(
          35,
          Math.min(r.order ? 84 : 98, 40 + ring() * 0.86) - Math.abs(turn) * 41,
        )
        drive(
          1,
          t.speedKph < limit ? 0.92 : 0,
          steer,
          clamp((t.speedKph - limit - 4) / 28, 0, 0.78),
        )
        slow = Math.abs(t.speedKph) < 3 ? slow + 1 : 0
        longest = Math.max(longest, slow)
      }
      const result = [
        r.status,
        r.time,
        r.delivered,
        r.lost,
        r.spills,
        r.score,
        r.metres,
        r.average,
        g.wear.health,
        +(longest / 30).toFixed(2),
      ]
      assert(
        r.time >= 60 && r.delivered >= 2 && r.score > 0 && longest < 120,
        JSON.stringify(result),
      )
      return result
    } else if (name === 'wreck') {
      const score = r.score
      g.wear.hitPart('motor', 100)
      drive(3, 1)
      assert(
        !g.finish.element.hidden && r.status === 'wrecked' && r.score === score,
        'Wreck result',
      )
    } else if (name === 'again') {
      document.querySelector('.k-retry').click()
      drive(30)
      assert(
        state() !== r &&
          state().left === 60 &&
          state().tea === 1 &&
          g.wear.health === 100 &&
          state().score === 0,
        'Restart',
      )
    }
    return [
      state().status,
      state().score,
      state().event.type,
      state().percent,
      state().left.toFixed(1),
      state().target.id,
      g.wear.health,
      +ring().toFixed(1),
      Math.round(t.speedKph),
    ]
  }
}
