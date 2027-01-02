// Use rally-study.py --mode 4 --region delivery --script scripts/rush-study.js
// --order 2 --shots start,idle,climb,arrival,paid,pickup,landing,roll,refill,repair,report,again,climb,wreck,again,climb,half,final,report,again,shift
;() => {
  const g = game,
    t = g.vehicle.telemetry
  const assert = (ok, message) => {
    if (!ok) throw Error(message)
  }
  const state = () => g.karak.run
  const checkClock = (cut) => {
    const r = state()
    const fare = document.querySelector('.shift-nav .fare')
    const nav = fare.parentElement
    const normal = Math.ceil(7 + r.leg.metres / 16)
    assert(r.timePercent === 100 - cut, 'Wrong time reduction')
    assert(r.leg.due === (normal * (100 - cut)) / 100, 'Wrong stop timer')
    const n = r.secondsLeft
    const clocks = document.querySelectorAll('.delivery-hud .time')
    assert(
      clocks.length === 1 &&
        clocks[0].textContent ===
          Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'),
      'Wrong stop clock',
    )
    assert(!/\d+(?:s| ث)|Late|متأخر/.test(fare.textContent), 'Second countdown')
    if (cut)
      assert(fare.textContent.includes('−' + cut + '%'), 'Missing time cut')
    else assert(!fare.textContent.includes('−'), 'Stale reduction')
    assert(nav.scrollWidth <= nav.clientWidth + 1, 'Stop timer overflow')
    assert(nav.querySelector('strong').clientWidth > 26, 'Hidden destination')
  }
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
    if (name === 'corridor') {
      const from = r.shop,
        to = r.target
      assert(
        from.x === -508 && from.z === -154 && to.x === -233 && to.z === 162,
        'Missing challenge seed',
      )
      const hits = []
      g.rig.scene.traverse((node) => {
        if (node.name !== 'Weathered sandstone') return
        const { x, z } = node.position
        if (Desert.delivery.onLane?.(x, z)) hits.push([x, z])
      })
      assert(
        !hits.length,
        'Rock centres blocking routes ' + JSON.stringify(hits),
      )
      const rock = (g.terrain.chaseRocks || []).filter(
        (p) => Math.hypot(p.x + 380, p.z + 10) < 35,
      )
      return [
        r.seed,
        r.path,
        from.x,
        from.z,
        to.x,
        to.z,
        rock.map((p) => [p.x, p.z]),
      ]
    }
    if (name === 'start') {
      assert(r.status === 'ready' && r.left === r.leg.due, 'Idle clock')
      assert(g.regionPois().length === 10, 'Missing sites')
      const { shop, target } = r
      const d = Math.hypot(target.x - shop.x, target.z - shop.z)
      assert(Math.abs(d - ring()) < 2, 'Start away from cafe')
      assert(r.leg.metres === Math.round(d), 'Wrong opening distance')
      assert(r.left === Math.ceil(7 + r.leg.metres / 16), 'Opening time')
      checkClock(0)
      let rise = 0,
        y = g.groundAt(shop.x, shop.z)
      for (let m = 1; m < d - 15; m++) {
        const h = g.groundAt(
          shop.x + (m * (target.x - shop.x)) / d,
          shop.z + (m * (target.z - shop.z)) / d,
        )
        rise = Math.max(rise, h - y)
        y = h
      }
      const grade = (Math.atan(rise) * 180) / Math.PI
      assert(grade < 34, 'Opening grade ' + grade)
      for (const [i, s] of [...r.cafes, ...r.customers].entries()) {
        const poi = g.regionPois()[i]
        assert(
          poi.x === s.x + s.dx && poi.z === s.z + s.dz,
          'Misplaced service site',
        )
      }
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
        metres: r.leg.metres,
        due: r.leg.due,
      }
    } else if (name === 'idle') {
      const hud = document.querySelector('.delivery-hud')
      const monitor = new MutationObserver(() => {})
      monitor.observe(hud, { subtree: true, attributes: true, childList: true })
      drive(60)
      const changes = monitor.takeRecords()
      monitor.disconnect()
      assert(
        r.status === 'ready' && r.left === r.leg.due,
        'Start moved while idle',
      )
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
      assert(ring() < r.leg.metres - 5, 'Touch drove away from customer')
    } else if (name === 'arrival' || name === 'paid') {
      // The touch pedal is held from launch. Stage the approach on the
      // final straight for any opening route. 'shift' drives end to end.
      if (name === 'arrival') {
        const { x, z, yaw } = Desert.delivery.start
        const p = r.target
        const a = 44 / Math.hypot(p.x - x, p.z - z)
        g.placeOnCourse(p.x + (x - p.x) * a, p.z + (z - p.z) * a, yaw, 0)
        drive(12)
      }
      if (name === 'paid') {
        for (let i = 0; i < 300 && r.order; i++) drive(1)
        window.release()
        assert(
          r.left > 0 && Math.abs(r.leg.metres - ring()) < 3,
          'Wrong return distance',
        )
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
        checkClock(10)
      }
    } else if (name === 'pickup' || name === 'refill') {
      const p = r.target
      if (name === 'pickup') {
        const other = r.cafes.find((c) => c !== p)
        warp(other.x, other.z)
        assert(!r.order && r.target === p, 'Wrong café refilled')
      }
      // Check at handoff, before the car can coast down a steep café site.
      g.placeOnCourse(p.x, p.z, 0, 0)
      let frames = 38
      while (!r.order && frames > 0) {
        drive(1)
        frames--
      }
      assert(r.order, 'No order at café')
      assert(Math.abs(r.leg.metres - ring()) < 3, 'Wrong new order distance')
      // Use the parking brake to wait for repairs on hillside cafés.
      drive(frames, 0, 0, 0, name === 'refill' ? 1 : 0)
      assert(r.tea === 1 && r.order, 'Café failed')
      assert(document.querySelector('.next-order').hidden, 'Stale next order')
      if (name === 'pickup') assert(r.target === window.next, 'Wrong order')
      checkClock(10)
    } else if (name === 'half' || name === 'final') {
      // Stage arrivals at the real markers. Only the game can increment
      // the delivery count, advance the clock and choose the next order.
      window.release?.()
      window.release = null
      const goal = name === 'half' ? 5 : 10
      for (let i = 0; i < 24 && r.delivered < goal; i++) {
        const p = r.target
        warp(p.x, p.z)
        if (r.status === 'complete') break
        assert(r.status === 'running' && r.target !== p, 'Missed handoff')
        checkClock(10 * r.delivered)
      }
      assert(r.delivered === goal && !r.order, 'Missing paid delivery')
      if (goal === 10) {
        assert(
          r.status === 'complete' && !r.target && !r.left,
          'Opened 11th order',
        )
        assert(
          !g.finish.element.hidden && r.event.type === 'paid',
          'Win missing',
        )
        assert(
          /All 10 delivered|تم توصيل الطلبات العشرة/.test(
            g.finish.element.textContent,
          ),
          'Win message',
        )
      } else {
        warp(r.target.x, r.target.z)
        checkClock(10 * goal)
      }
      return {
        delivered: r.delivered,
        left: r.left,
        due: r.leg.due,
        status: r.status,
      }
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
      drive(12, 0, 0, 0, 1)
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
      if (r.status === 'running') {
        r.left = 0.1
        drive(10)
      }
      assert(
        !g.finish.element.hidden &&
          ['complete', 'timeout'].includes(r.status) &&
          r.caption &&
          r.code.startsWith('K-'),
        'Report',
      )
      // The PNG replaces the canvas as soon as the browser decodes it.
      const preview = g.finish.element.querySelector('.k-print > :first-child')
      assert(
        (preview instanceof HTMLCanvasElement &&
          preview.getAttribute('aria-label') === r.caption) ||
          (preview instanceof HTMLImageElement &&
            preview.naturalWidth === 1080 &&
            preview.alt === r.caption),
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
    } else if (name === 'shift' || name === 'to-buzzer') {
      // Climb leaves the touch accelerator held for an optional staged
      // arrival. Release that pointer before this driver supplies axes,
      // otherwise the touch poll replaces every steering and brake input.
      window.release?.()
      window.release = null
      // A continuous drive through the live world. No teleports, clock
      // overrides or forced results. Steering uses the same reference as
      // the race-line study and has no knowledge of obstacles.
      const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
      const exits = [],
        samples = []
      let slow = 0,
        reverse = 0,
        longest = 0
      const frames = name === 'to-buzzer' ? 30 * 900 : 4500
      for (
        let i = 0;
        i < frames && (r.status === 'running' || r.status === 'ready');
        i++
      ) {
        if (r.towing) {
          slow = reverse = 0
          drive(1)
          continue
        }
        const target = r.target
        if (i % 150 === 0)
          samples.push([
            i / 30,
            Math.round(g.curPos.x),
            Math.round(g.curPos.z),
            Math.round(ring()),
            Math.round(t.speedKph),
            t.wheelsOnGround,
            target.id,
          ])
        const delta =
          Math.atan2(target.x - g.curPos.x, target.z - g.curPos.z) -
          Math.atan2(g.forward.x, g.forward.z)
        const turn = Math.atan2(Math.sin(delta), Math.cos(delta))
        const steer = clamp(1.76 * turn - 0.23 * (t.yawRate || 0), -1, 1)
        const limit = Math.max(
          35,
          Math.min(r.order ? 84 : 98, 40 + ring() * 0.86) - Math.abs(turn) * 41,
        )
        // A straight bearing can hit traffic or a rock. Use the normal
        // brake/reverse control once pinned and log the spot for replay.
        if (slow === 30 && !reverse) {
          exits.push([
            g.curPos.x,
            g.curPos.z,
            target.x,
            target.z,
            g.wear.health,
          ])
          reverse = 48
        }
        // This driver injects axes directly, so it must also send the
        // held brake flag that a real touch input poll would supply.
        g.input.vehicle.buttonBrake = reverse > 0
        if (reverse) {
          drive(1, 0, -steer, 1)
          reverse--
        } else {
          drive(
            1,
            t.speedKph < limit ? 0.92 : 0,
            steer,
            clamp((t.speedKph - limit - 4) / 28, 0, 0.78),
          )
        }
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
        exits,
      ]
      assert(
        r.time >= 60 && r.delivered >= 2 && r.score > 0 && longest < 120,
        JSON.stringify({ result, samples }),
      )
      if (name === 'to-buzzer')
        assert(
          r.status === 'timeout' && r.left === 0 && !g.finish.element.hidden,
          'Shift did not finish naturally ' + JSON.stringify(result),
        )
      return result
    } else if (name === 'wreck') {
      assert(r.status === 'running' && r.left > 6, 'Need an active shift')
      window.release?.()
      const score = r.score
      const delivered = r.delivered
      assert(r.order && r.tea > 0, 'Tow test needs an active delivery')
      g.wear.hitPart('motor', 100)
      drive(3, 1)
      assert(
        g.extreme.destroyed &&
          r.towing &&
          r.score === score &&
          !r.order &&
          !r.tea,
        'Tow',
      )
      drive(149)
      assert(
        !g.extreme.destroyed &&
          g.wear.health === 100 &&
          r.score === score &&
          r.delivered === delivered &&
          r.target.cafe,
        'Repair',
      )
      r.left = 0.05
      drive(3)
    } else if (name === 'again') {
      const { shop, first } = Desert.delivery
      document.querySelector('.k-retry').click()
      // Let the pad process the restart before the next pointerdown.
      // Scripted driving normally bypasses the input poll.
      const update = g.input.update
      g.input.update = controlsUpdate
      drive(30)
      g.input.update = update
      assert(
        state() !== r &&
          state().left === state().leg.due &&
          state().timePercent === 100 &&
          state().shop !== shop &&
          state().target !== first &&
          Math.abs(ring() - state().leg.metres) < 2 &&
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
      state().target?.id,
      g.wear.health,
      state().target ? +ring().toFixed(1) : 0,
      Math.round(t.speedKph),
    ]
  }
}
