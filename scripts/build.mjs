import { originalEdge } from '../src/gameplay/world.js'
import { wakeGL } from '../src/wake-light.js'
import { Script } from 'node:vm'
import { sharedMaterials } from './shared-materials.mjs'
import fs from 'node:fs'
import { basename } from 'node:path'
import { build, transform } from 'esbuild'
import { sandAssets } from './sand-assets.mjs'
import { packField } from './pack-field.mjs'
import { packLaunch } from './pack-launch.mjs'
import { createHash } from 'node:crypto'
const hash = (x) => createHash('sha256').update(x).digest('hex')
const read = (name) => fs.readFileSync('base/' + name, 'utf8')
const write = (name, data) => fs.writeFileSync('dist/' + name, data)
fs.mkdirSync('dist', { recursive: true })
fs.cpSync('public', 'dist', { recursive: true })
const release = process.argv.includes('--release')
for (const dir of ['audio', 'photos', 'fonts', 'models', 'textures'])
  if (release || !fs.existsSync('dist/' + dir))
    fs.cpSync('base/' + dir, 'dist/' + dir, { recursive: true })
// The large boulders use the same world-space sandstone as the cliffs.
// Grass and shrubs use solid geometry. Keep the original assets in source,
// outside web and offline bundles, including on incremental builds.
const sourceOnly = [
  'bluff.webp', 'crag.webp', 'crag-normal.webp',
  'grass.webp', 'grass.mesh', 'seed.mesh',
  'brush.webp', 'brush.mesh', 'thorn.webp', 'thorn.mesh',
]
for (const file of sourceOnly) fs.rmSync('dist/field/' + file, { force: true })
fs.cpSync('assets/field', 'dist/field', {
  recursive: true,
  filter: (src) => !sourceOnly.includes(basename(src)),
})
fs.cpSync('assets/strata', 'dist/textures', { recursive: true })
await sandAssets()
await packField()
let game = read('game.js')
const physics = packLaunch(game)
const manifest = JSON.parse(read('bundle.json'))
// Bound this adapter to the known shipped engine. Refuse an ambiguous match if the base changes.
function edit(from, to) {
  if (game.split(from).length !== 2)
    throw Error('Release adapter no longer matches ' + from)
  game = game.replace(from, () => to)
}
// Fetch and compile the original physics bytes in parallel with game.js.
edit(physics.expression, 'window.ShamalStart.physics()')
// Reuse the shipped coordinates, including rotated falaj sections, without
// making every small tent pole or loose prop an immovable Rapier body.
{
  const start = game.indexOf('function Ml(C,A){')
  const end = game.indexOf('function sC(C,A,I,g,i,B,Q=0)', start)
  if (start < 0 || end < start || end - start > 950)
    throw Error('Landmark layout adapter changed')
  edit(
    game.slice(start, end),
    'function Ml(C,A){return window.Desert.landmarkContacts(C,A,yI().pois,$F,XF,KA,Xr)}',
  )
}
edit(
  'this.extreme.enabled&&!this.extreme.destroyed&&this.extremeCollisions.sync(this.impactSources(),this.curPos)',
  'window.Desert.syncTraffic(this)',
)
// The first daytime convoy used to clip a parked wagon 14 seconds after
// Free Drive opened. Move its entire loop behind the start, including dust
// and physical bodies, without giving the player collision immunity.
edit(
  'wh=[{cx:-140,cz:100,major:210,minor:48,bearing:2.7,',
  'wh=[{cx:-140,cz:70,major:210,minor:48,bearing:2.7,',
)
// Day and night both compute the traffic pose here, before collision
// capture and before instancing. Leave the analytic fallback for boot.
edit(
  'I.yaw=Math.atan2(I.fx,I.fz),I.y=KA(I.x,I.z);let s=g/2',
  'I.yaw=Math.atan2(I.fx,I.fz);if(typeof window!=="undefined"&&window.Desert?.seatConvoy?.(I))return I;I.y=KA(I.x,I.z);let s=g/2',
)
edit(
  'I.z=C.cz+C.major*B*i+C.minor*Q*g,I.y=KA(I.x,I.z)',
  'I.z=C.cz+C.major*B*i+C.minor*Q*g,I.y=window.Desert.trafficHeight(I.x,I.z)??KA(I.x,I.z)',
)
// Keep traffic aligned with the bank and the slope under the rendered car.
// Capture just vehicle orientations. A bird or herd member needs no copy.
edit(
  'this.actors[A]={id:A,kind:this.kind,active:',
  'this.actors[A]={id:A,kind:this.kind,rotation:this.kind==="vehicle"?I.quaternion.clone():null,active:',
)
edit(
  'this.world.step(this.extreme.enabled?this.extremeCollisions.events:void 0)',
  // No active player body during the five-second tow. Keep the original
  // fixed-step timers, but skip redundant broadphase and contact queries.
  '!this.extreme.destroyed&&(this.world.step(this.extreme.enabled?this.extremeCollisions.events:void 0),this.carContacts?.after())',
)
edit('this.vehicle.body.enableCcd(A)', 'this.vehicle.body.enableCcd(!0)')
// Keep the tyre blocks and raised sidewall hoops. The forged rim includes
// a single rotor, lug recesses and the correctly sized bead flange.
{
  const start = game.indexOf(
    'let t=(n,r,D)=>{let c=new RA(n,n,r,D)',
    game.indexOf('function CF(C)'),
  )
  const end = game.indexOf('function _d(C,A)', start)
  if (start < 0 || end < start || end - start > 3700)
    throw Error('Rim adapter out of date')
  edit(
    game.slice(start, end),
    'for(let n of [-1,1])for(let l of[.296,.31,.35]){let k=new Jg(l,.0035,4,48);k.rotateY(Math.PI/2),k.translate(n*(l<.31?.163:.168),0,0),A.push(k)}for(let r=0;r<A.length;r++)if(A[r].index){let D=A[r];A[r]=D.toNonIndexed(),D.dispose()}let E=ng(A,!1)??Q;for(let n of A)if(n!==E)n.dispose();E.computeBoundingSphere();return {tyre:E,rim:window.Desert.forge(C)}}',
  )
  edit(
    'rim:A?aB(14673386,.42,.25):aB(sB.steel,.34,.82)',
    'rim:A?aB(12370112,.33,.67):aB(10395552,.36,.74)',
  )
}
// Match the WebGPU herd shader. Correct the planted hooves for the
// remaining grade while leaving shoulders and heads free to move.
edit(
  'attribute float aPhase, aGait;',
  'attribute float aPhase, aGait; attribute vec2 aGrade;',
)
edit(
  'result.y += sin(cycle*2.0) * 0.012',
  'result.y += dot(aGrade,result.xz)*(1.0-smoothstep(.08,${i*1.1},p.y)); result.y += sin(cycle*2.0) * 0.012',
)
// Keep the pickup seam and both sides of the off-road wagon continuous.
edit(
  'C.add(TC(n,o<0),"body",EC),C.add(TC(s.slice(a),o<0),"body",EC)}else C.add(TC(s,o<0),"body",EC)',
  'C.add(window.Desert.skin(TC,n,o,E),"body",EC),C.add(window.Desert.skin(TC,s.slice(a),o,E),"body",EC)}else C.add(window.Desert.skin(TC,s,o,E),"body",EC)',
)
edit(
  'matchMedia("(pointer: coarse)").matches&&(this.input.touch.show()',
  'window.Desert.hasTouch&&(this.input.touch.show()',
)
// A tip is marked seen when it opens. Finish its dwell and close it even
// if it happened to be the final tip in this save.
edit(
  '!this.firstRun.done&&this.firstRun.update(',
  '(!this.firstRun.done||this.firstRun.showing)&&this.firstRun.update(',
)
// Use the same touch capability as the active controls. Querying a fresh
// MediaQueryList after HUD writes on every onboarding frame forces layout.
edit(
  'this.firstRun.update(I,{touch:matchMedia("(pointer: coarse)").matches,',
  'this.firstRun.update(I,{touch:window.Desert.hasTouch,',
)
edit(
  'matchMedia("(pointer: coarse)").matches&&(this.input.touch.element.hidden=!1)',
  'window.Desert.hasTouch&&(this.input.touch.element.hidden=!1)',
)
edit(
  'stickAvailable:()=>matchMedia("(pointer: coarse)").matches&&',
  'stickAvailable:()=>window.Desert.hasTouch&&',
)
edit(
  'new aQ().load(window.shamalAsset("/textures/cirrus.webp"))',
  'new aQ().load(window.shamalAsset("/textures/cirrus.webp"),map=>window.Desert.resizeMap(map,window.Desert.limited?768:window.Desert.mobile?1024:1536))',
)
// Prime both renderers from the engine's one image cache, before its first
// draw. Otherwise the WebGL shader can briefly read six black placeholders.
// The old sand fan material is replaced before the first frame. Loading
// its full normal map here would bypass the format and memory checks.
edit('normalMap:Pg("dense_sand","normal"),normalScale:new EA(.45,.45)', 'normalMap:null')
edit('function Pg(C,A){let I=C+"-"+A,g=Cd.get(I);',
  'function Pg(C,A){let I=C+"-"+A,g=window.Desert.sandAlias(C,A)??Cd.get(I);')
edit(
  'let i=typeof document>"u"?new Kg:new aQ().load(window.shamalAsset("/textures/"+I+".jpg"));',
  'let i;if(typeof document>"u")i=new Kg;else{let ready=new Promise((done,fail)=>{i=new aQ().load(window.shamalAsset(I==="aerial_beach_01-normal"?"/field/bedforms.webp":"/textures/"+I+".jpg"),t=>{window.Desert.resizeScan(t,C,A);done()},void 0,fail)});ready.catch(()=>{});i.shamalReady=ready}',
)
// WebGPU promotes non-normalized Uint16 GPU attributes on first upload.
// Allocate dynamic index streams at their final width, preserving the
// references updated by both the WebGL and WebGPU game loops.
edit(
  'indices=new Uint16Array(4*(Zt-1)*(ni-1)*6)',
  'indices=new Uint32Array(4*(Zt-1)*(ni-1)*6)',
)
edit(
  'indices=new Uint16Array(LQ*(Pt-1)*6)',
  'indices=new Uint32Array(LQ*(Pt-1)*6)',
)
edit('Qd=2,rr=class', 'Qd=window.Desert.mobile?1:2,rr=class')
// The daytime fleet has the same wagon and pickup as the night convoy.
// Repaint its baked parts, fitting alloy wheels on the daytime wagon.
edit(
  'return{root:g,lampMount:c,lampOffset:h,rideHeight:-no,wheels:l,',
  'return{root:g,lampMount:c,lampOffset:h,rideHeight:-no,wheels:l,palette:B,',
)
edit(
  'dayTraffic=new yh(A=>ro({body:A?"pickup":"wagon",paint:A?"safari":"bone",wheels:A?"steel":"alloy"}))',
  'dayTraffic=new yh(A=>window.Desert.dayRig(this.convoys.bodies.variants[A],XR(pS(A?"safari":"bone")),A?null:CF("alloy")))',
)
edit(
  'i.root.updateMatrixWorld(!0);let B=new Map,Q=[]',
  'i.root?.updateMatrixWorld(!0);let B=new Map,Q=[]',
)
edit(
  'i.root.traverse(e=>{if(!(e instanceof LA))return;',
  'if(i.copyParts)i.copyParts(t);else i.root.traverse(e=>{if(!(e instanceof LA))return;',
)
// All four wheels use identical geometry in their own local space.
// Only bake the first pair of buffers. The group owns the shared pair.
edit(
  'return!1}),s=e.geometry.clone();for(let a of Object.keys(s.attributes))',
  'return!1});if(o>0)return t(e.geometry,E,o,i.wheels[o].matrixWorld.clone());let s=e.geometry.clone();for(let a of Object.keys(s.attributes))',
)
edit(
  'I.mesh.geometry.dispose(),I.mesh.dispose();A.view.dispose()',
  'I.mesh.dispose();A.view.dispose()',
)
edit(
  'this.variants.push({view:i,batches:Q,count:0})',
  'this.variants.push({view:window.Desert.traffic(i,Q,window.Desert.mobile),batches:Q,count:0})',
)
edit(
  'this.tier=A;let I=nr[A];this.rig.applyQuality(I)',
  'if(window.Desert.safeGraphics)A="low";this.tier=A;let I=window.Desert.profile(A,this.settings,nr[A]);this.rig.applyQuality(I)',
)
edit(
  'this.renderer.setDrawingBufferSize(A,I,Math.min(window.devicePixelRatio,this.maxPixelRatio))',
  'window.Desert.resizeRenderer(this.renderer,A,I,window.Desert.drawingRatio(A,I,this.maxPixelRatio))',
)
edit(
  'onResize=()=>{let{clientWidth:A,clientHeight:I}=this.rig.renderer.domElement;',
  'onResize=(scaleOnly)=>{let{clientWidth:A,clientHeight:I}=scaleOnly===true?window.Desert.renderSize(this.rig.renderer):this.rig.renderer.domElement;',
)
edit(
  'this.watchdog.sample(I,this.tier,this.settings.quality!=="auto")',
  'window.Desert.frameBudget(this,I)',
)
edit(
  'this.running)return;requestAnimationFrame(this.frame);let I=Math.min((A-this.lastTime)/1e3,.25)',
  // A delayed browser callback can predate the end of loading or recovery.
  // Never charge that negative interval to the fixed-step accumulator.
  'this.running)return;window.Desert.next(this.frame);if(window.Desert.contextLost)return;A=Math.max(A,this.lastTime);window.Desert.historyMeter?.push(this,A-this.lastTime,document.hidden);let I=Math.min((A-this.lastTime)/1e3,.25)',
)
edit(
  'return C?A>=6&&g<45e5?"medium":"low":A<=4?"medium":"high"',
  'return C?window.Desert.autoTier(A,I,document.wasDiscarded):window.Desert.desktopTier(A)',
)
edit(
  'antialias:!0,powerPreference:"high-performance"',
  'antialias:!1,powerPreference:"high-performance"',
)
edit(
  'this.perfNote.textContent=I.join(',
  'this.perfNote.textContent=window.Desert.performanceNote(dF[A.tier],I).join(',
)
// A hidden compass has zero width throughout a timed event. Trust the
// observer instead of asking for a synchronous layout on every frame.
edit(
  'this.width===0&&(this.width=this.element.clientWidth);let B=',
  'if(!this.width)return;let B=',
)
// Refill the same typed arrays and GPU buffers when a tile changes LOD
// or leaves the resident set. Reuse only slots of the exact grid size.
// Start with the actual mobile radius, including the initial warm-up.
// Alignment probes must be inside the active physics grid.
edit(
  'scatter=new Qh;',
  'scatter=window.Desert.streamScenery(new Qh,nC,tG,ef,Ef);',
)
// GQ reads DE.softness. Resolve the surface and the underlying dune only
// once for a scatter candidate. Reject impossible gravel before sampling
// the four neighbours and defer the centre height until the slope passes.
edit(
  'D=B+n*nC,c=GQ(r,D),h=KA(r,D),w=1.4,y=',
  'D=B+n*nC,field=qB||window.Desert.eventGround?null:lD(r,D),k=surfaceWithField(r,D,field),c=k.softness,U=_I(A*7+s*3,I*11+s*5);' +
    'if(c>sf&&(c>.8||U<.74))continue;let w=1.4,y=',
)
edit(
  'let k=DE(r,D),M=Math.max(k.greatDune,pQ(r,D)),U=_I(A*7+s*3,I*11+s*5),d;',
  'let h=heightWithField(r,D,field),M=Math.max(k.greatDune,pQ(r,D)),d;',
)
edit(
  'c>sf){if(c>.8||U<.74)continue;d="gravel"}else',
  'c>sf)d="gravel";else',
)
edit(
  'profile=nr.high;preload',
  'profile=window.Desert.mobile?window.Desert.profile("low",null,nr.low):window.Desert.profile("medium",null,nr.medium);preload',
)
edit(
  '[-30,210]],i=0;for(let[B,Q]of g){',
  '[-30,210]],i=0;for(let[B,Q]of g){if(Math.abs(B)>Qd*gg||Math.abs(Q)>Qd*gg)continue;',
)
edit(
  'refresh(A,I){this.focusX=A,this.focusZ=I;',
  'refresh(A,I){if(window.Desert.mobile&&window.Desert.sameTiles(this,A,I,NR))return;this.focusX=A,this.focusZ=I;',
)
// The terrain and Rapier sample the same 2 m grid. Preserve raw heights
// on the chunk and interpolate seams on a separate scratch copy.
edit(
  'let I=gd(A.cx,A.cz),g=this.rapier',
  'let I=window.Desert.heights(A,KA),g=this.rapier',
)
// Save the existing terrain query alongside the colour on the three
// closest LODs. Avoid another procedural noise evaluation for grip cues.
edit(
  'function Id(C,A,I,g){let i=DE(I,g);',
  'function surveyVertex(C,A,I,g){' +
    'let field=qB||window.Desert.eventGround?null:lD(I,g);' +
    'let y=heightWithField(I,g,field);Id(C,A,I,g,field);return y}' +
    'function Id(C,A,I,g,field){let i=surfaceWithField(I,g,field);if(C.fines){C.fines[2*A]=Math.round(i.softness*255);C.fines[2*A+1]=Math.round(i.iron*255)}',
)
edit('function $y(C,A,I,g=uR){', 'function $y(C,A,I,g=uR,reuse,chunk){')
edit(
  'for(let l=0;l<=I;l++){let k=i+l*Q;for(let M=0;M<=I;M++)s[l*(I+1)+M]=KA(k,B+M*Q)}Qr(s,I,g.west',
  'window.Desert.sampleTile(chunk,I,i,B,s,o,KA,Id,surveyVertex);Qr(s,I,g.west',
)
edit(
  'E[d*3+2]=U,Id(o,d,k,U)',
  'E[d*3+2]=U',
)
edit(
  'this.buildNext();this.updateStats()}setQuality(A){this.profile=A}',
  'this.buildNext();this.updateStats();if(window.Desert.mobile){jy();window.Desert.approach(this,A,I,KA,Id)}}setQuality(A){this.profile=A}',
)
edit(
  'E=new Float32Array(e*3),o=new Float32Array(e*3),s=new Float32Array(t);',
  'E=reuse?.attributes.position.array??new Float32Array(e*3),o=reuse?.attributes.color.array??new Float32Array(e*3),s=new Float32Array(t);',
)
edit(
  'let h=new Float32Array(e*3);',
  'let h=reuse?.attributes.normal.array??new Float32Array(e*3);',
)
edit(
  'let y=new OA;return y.setAttribute("position",new WA(E,3))',
  'if(reuse){for(let attr of Object.values(reuse.attributes))attr.needsUpdate=!0;reuse.computeBoundingSphere();return reuse}let y=new OA;return y.setAttribute("position",new WA(E,3))',
)
edit(
  'this.group.remove(A.mesh),A.mesh.geometry.dispose()',
  'window.Desert.park(this,A.mesh)',
)
edit(
  'this.group.remove(i.mesh),i.mesh.geometry.dispose()',
  'window.Desert.park(this,i.mesh)',
)
// Changing only the seam to another LOD must not discard a complete
// terrain tile. Keep the same edge key for subsequent queue refreshes.
edit(
  'i=this.edgeRatios(A.cx,A.cz,g,this.focusX,this.focusZ);A.mesh&&',
  'i=this.edgeRatios(A.cx,A.cz,g,this.focusX,this.focusZ);if(window.Desert.mobile&&A.lod===g&&window.Desert.stitch(this,A,xt[g],i,KA,Br)){A.edges=`${i.west},${i.east},${i.south},${i.north}`;return}A.mesh&&',
)
edit(
  'A.mesh.geometry.dispose(),this.group.remove(A.mesh),A.mesh=null);let B=$y(A.cx,A.cz,xt[g],i),Q=new LA(B,this.material);',
  'window.Desert.park(this,A.mesh),A.mesh=null);let Q=window.Desert.tile(this,A,xt[g],i,$y,LA);',
)
// The WebGL renderer has bound the target and allocated storage here.
// Unmarked textures and first uploads retain Three's normal transfer.
edit(
  'NA&&XA(u,yA,YA,QI)',
  'NA&&(u.sandRows?.webgl(F.__webglTexture,yA,C,I,YA,QI)||XA(u,yA,YA,QI))',
)
edit(
  'let o=Math.round(I/8)*8,s=Math.round(g/8)*8,a=o!==this.cx||s!==this.cz',
  'let o=window.Desert.mobile?window.Desert.patchCenter(I,this.cx):Math.round(I/8)*8,s=window.Desert.mobile?window.Desert.patchCenter(g,this.cz):Math.round(g/8)*8,a=o!==this.cx||s!==this.cz',
)
const patchGeometry = enginePart(
  'let I=new OA,g=new Float32Array(Cg*Cg*3)',
  'I.setAttribute("position",new WA(g,3))',
  470,
)
edit(
  patchGeometry,
  'let side=window.Desert.patchSize,steps=side-1;' +
    patchGeometry
      .replaceAll('Cg', 'side')
      .replaceAll('Qo', 'steps')
      .replace(
        'B.set([E,o,s,E,s,a],Q),Q+=6',
        'B[Q++]=E,B[Q++]=o,B[Q++]=s,B[Q++]=E,B[Q++]=s,B[Q++]=a',
      ),
)
edit(
  enginePart(
    'recenter(A,I){this.cx=A,this.cz=I;let g=new Float32Array(625)',
    'let Q=this.mesh.geometry.getAttribute("normal")',
    625,
  ),
  'recenter(A,I){window.Desert.samplePatch(this,A,I,KA,Ad);let g=this.patchY,i=this.patchRGB,B=this.patchN;',
)
// Preserve the original terrain interpolation while concentrating the
// same number of vertices in and around the wheel tracks.
const patchStart = game.indexOf(
  'for(let E=0;E<Cg;E++)for(let o=0;o<Cg;o++){let s=E/8,a=o/8',
)
const patchEnd = game.indexOf(
  't.needsUpdate=e.needsUpdate=Q.needsUpdate=!0,this.mesh.geometry.computeBoundingSphere()',
  patchStart,
)
if (patchStart < 0 || patchEnd <= patchStart || patchEnd - patchStart > 700)
  throw Error('Unexpected patch interpolation')
edit(
  game.slice(patchStart, patchEnd),
  'window.Desert.fitPatch(A,I,g,i,B,t.array,e.array,Q.array);',
)
// The patch is never frustum culled. Its centre is known and its terrain
// extents are well within the conservative radius.
edit(
  'this.mesh.geometry.computeBoundingSphere(),this.uniforms.uPatchArea.value.set(A,I,MC,1)',
  '(this.mesh.geometry.boundingSphere??=new Rg(new N,96)).center.set(A,g[312],I),this.uniforms.uPatchArea.value.set(A,I,MC,1)',
)
// Only after the vehicle picker has committed a selection. Race setup can
// share preparation work with the engine, even if the player goes back.
edit('let t=Q.open();dm?.remove();let e=await t;',
  'let t=Q.open();dm?.remove();B.then(s=>{if(s)window.Desert.prime(Pg,()=>Promise.all([kC.init(),uy()]))});let e=await t;')
edit('let A=await fetch(window.shamalAsset("/models/"+C+".mesh"));if(!A.ok)throw new Error("Could not load "+C+" model: "+A.status);let I=await A.arrayBuffer(),',
  'let I=await window.Desert.animalMesh(C),')
edit(
  'await Promise.all([kC.init(),uy()]),new C(A,I)',
  'await Promise.all([window.Desert.core(),window.Desert.prepare(A)]),window.Desert.sim=kC,new C(A,I)',
)
edit(
  'this.renderer=new Ha({canvas:A',
  'this.renderer=window.Desert.renderer||new Ha({canvas:A',
)
edit('this.setSize(A.clientWidth,A.clientHeight),this.renderer.shadowMap.enabled=!0',
  'window.Desert.startMaps(this.renderer,Cd),this.setSize(A.clientWidth,A.clientHeight),this.renderer.shadowMap.enabled=!0')
edit(
  'this.environment=new $n(this.renderer,this.sky.mesh)',
  'this.environment=window.Desert.environment||new $n(this.renderer,this.sky.mesh)',
)
edit(
  'o=await E.Game.create(C,A)',
  'await window.Desert.paintTurn();o=await E.Game.create(C,A);window.Desert.map=Pg;await window.Desert.attach(o);await window.Desert.opening(o)',
)
edit(
  'this.photo.active?this.photo.render(this.rig.renderer,this.rig.scene,this.chase.camera):this.rig.renderer.render(this.rig.scene,this.chase.camera)',
  'window.Desert.field(this),this.minimap?.update(I,yI().pois),window.Desert.draw(this)',
)
edit(
  'this.rig.renderer.info.render.calls',
  '(this.rig.renderer.info.render.calls??this.rig.renderer.info.render.drawCalls)',
)
edit('g||Q.waiting(', 'Q.waiting(')
edit(
  'catch(s){return Ek(s)}Q.close()',
  'catch(s){if(!window.Desert.recover(s))return Ek(s);return}Q.close()',
)
edit(
  'this.go.disabled=!0,this.go.textContent=A,this.element.inert=!0',
  'this.quick.disabled=this.go.disabled=!0,(this.quickStart?this.quick:this.go).textContent=Ug?"جاري التحميل…":A,this.element.inert=!0',
)
edit(
  'i.customProgramCacheKey=()=>g?"shamal-wrap-"',
  'i.shamalArtwork=A,i.customProgramCacheKey=()=>g?"shamal-wrap-"',
)
// The dormant Suhail variant has a generated fallback atlas. No external
// sponsor images are supplied in the private base or the offline manifest.
edit(
  'function OR(){let C="/livery/suhail/",A=g=>new Promise(i=>{let B=new Image;B.onload=()=>i(B),B.onerror=()=>i(null),B.src=window.shamalAsset(C+g)}),I=Object.keys(Nd);return Promise.all(I.map(g=>A(Nd[g]))).then(g=>{let i={};return I.forEach((B,Q)=>{i[B]=g[Q]}),i})}',
  'function OR(){return Promise.resolve(jR)}',
)
edit(
  'this.tier=this.settings.quality==="auto"?zD():this.settings.quality',
  'this.tier=window.Desert.ultra?"high":this.settings.quality==="auto"?zD():this.settings.quality',
)
edit(
  'let i=["abcdef","bcfg","acdfg","abc"],B=',
  'let i=window.Desert.playerPlate||["abcdef","bcfg","acdfg","abc"],B=',
)
edit('(t-1.5)*.063+e+.028', '(t-(i.length-1)*.5)*(i.length>4?.055:.063)+e+.028')
// Upgrade the player's model. Traffic uses the original lighter meshes.
const makeView =
  'ro(this.settings.vehicle,this.settings.duneBash,Number(lg("stripes"))||0)'
for (const next of ['this.headlights.mount', 'this.view.root.position.copy']) {
  edit(
    'this.view=' + makeView + ',' + next,
    'this.view=window.Desert.customise(window.Desert.buildVehicle(this.settings.vehicle,()=>' +
      makeView +
      ')' +
      ',this.settings.vehicle),' +
      next,
  )
}
edit(
  'let l=new eQ(n);l.colorSpace=tg',
  'window.Desert.signage(r,C,A);let l=new eQ(n);l.colorSpace=tg',
)
edit('c(0,0,9.55,37.4,3.5,1.5,B)', 'c(0,0,9.55,23.83,3.5,1.5,B)')
edit(
  'function c(U,d,p,G,K,R,f,q=0,b=0,L){let W=C.at(U,d)',
  'function c(U,d,p,G,K,R,f,q=0,b=0,L){if(p===9.55&&G===.65)return;let W=C.at(U,d)',
)
edit(
  'k.setIndex(s);let M=new yg({map:l,side:NI})',
  'k.setIndex(s);k.computeVertexNormals();let M=new yg({map:l,side:NI})',
)
const findsStart = game.indexOf('function Sl(){')
const findsEnd = game.indexOf('var qp,Yp,ll,MF,UF,uF,Lp,Xr,wl=', findsStart)
if (
  findsStart < 0 ||
  findsEnd < 0 ||
  !game.slice(findsStart, findsEnd).includes('function NF(C)')
)
  throw Error('Missing discovery models')
edit(
  game.slice(findsStart, findsEnd),
  'function Sl(){return window.Desert.discoveries(Xr,KA)}',
)
edit(
  't.forEach((U,d)=>{y.setMatrixAt(d,U),y.setColorAt(d,e[d])}),y.receiveShadow=!0',
  'window.Desert.circuitProps(I,y,t,e),y.receiveShadow=!0',
)
// Custom sites own the terrain fitting. Keep the original builder for the
// remaining landmarks and preserve every ID used by the map and discovery log.
edit(
  'pois:Wl,padFootprints:{watchtower:{lengthR:11,widthR:11,angle:0}',
  'pois:window.Desert.sharjah(Wl,vI),padFootprints:{almadam:{lengthR:26,widthR:23,angle:0},camelrock:{lengthR:18,widthR:10,angle:0},watchtower:{lengthR:17,widthR:17,angle:0}',
)
// Unload both pinned meshes and imported landmark batches on area changes.
edit(
  'function ym(C){C.traverse(A=>{if(!(A instanceof LA))return;A instanceof Ag&&A.dispose(),A.geometry.dispose();let I=A.material;if(Array.isArray(I))for(let g of I)g.dispose();else I.dispose()})}',
  '',
)
edit(
  'ym(this.worldProps),this.worldProps.clear(),this.resetExtremeWorld()',
  'window.Desert.disposeRegion(this,()=>{this.resetExtremeWorld()',
)
edit(
  'this.settings.region=A,this.syncMode(),this.applyBodyTuning(),XI(this.settings),this.choosing=g,',
  'this.settings.region=A,this.syncMode(),this.applyBodyTuning(),XI(this.settings)}),this.choosing=g,',
)
// Sculpt the sand *after* levelling the site but before either the
// colour sampler or the collision grid stores its terrain height.
edit('return[{x:A.x,z:A.z,ca:Math.cos(I.angle)', 'return[{drift:A.drift,x:A.x,z:A.z,ca:Math.cos(I.angle)')
edit('I+=(g.target-I)*(1-CB(1,g.blend,e)))}return I}', 'I+=(g.target-I)*(1-CB(1,g.blend,e)),g.drift&&e<1&&(I+=g.drift(i,B)*(1-CB(.92,1,e))))}return I}')
edit('for(let A of yI().pois){let I=qF(A)', 'for(let A of yI().pois){let built=window.Desert.site(A,KA,xI,gG,window.Desert.mobile,$F,yI().id);if(built){C.add(built);continue}let I=qF(A)')
edit(
  'i.name=A.id,C.add(i)}return C}function fF',
  'i.name=A.id,window.Desert.landmarks(i,A,g),C.add(i)}return C}function fF',
)
{
  const start=game.indexOf('function fF(C){C.updateMatrixWorld(!0);')
  const end=game.indexOf('function jp(C){',start)
  if(start<0||end<=start||!game.slice(start,end).includes('landmark bake dropped'))
    throw Error('Landmark batch adapter out of date')
  edit(game.slice(start,end),'')
  edit('let i=fF(I);i.name=A.id','let i=window.Desert.batchLandmark(I,A.id);i.name=A.id')
}
edit(
  'new EB(Q,t,e,2,Math.min(.07,Math.min(Q,t,e)*.15))',
  'new EB(Q,t,e,1,Math.min(.07,Math.min(Q,t,e)*.15))',
)
// Keep every frond and branch on small screens. Use wider leaflet pairs
// and a lighter cross-section on twigs. Advance the RNG for skipped leaves.
edit(
  'k=w>.08?24:10,M=w>.08?14:6,U=l.computeFrenetFrames',
  'k=w>.08?24:6,M=w>.08?14:5,U=l.computeFrenetFrames',
)
edit(
  'E(G,R,l,(.022+Math.sin(p*Math.PI)*.023)*(.8+Q()*.4),.01+Q()*.005)',
  'window.Desert.trimFoliage&&d%2?(Q(),Q(),Q(),Q(),Q()):E(G,R,l,(.022+Math.sin(p*Math.PI)*.023)*(.8+Q()*.4),(.01+Q()*.005)*(window.Desert.trimFoliage?1.76:1))',
)
// Keep the original lateral dead zone. A shorter throttle stroke lets the
// player reach full throttle without dragging a thumb off the bottom edge.
// Cap lateral travel at reachable screen coordinates even in short landscape.
edit(
  'this.knobTravel=Math.min(62,',
  'this.steerTravel=Math.min(62,Q.width/2+5),this.knobTravel=Math.min(62,',
)
edit('function DF(C,A,I){let g=10+', 'function DF(C,A,I,limit=62){let g=10+')
edit('B=_B((Math.abs(C)-i)/(62-i),0,1)', 'B=_B((Math.abs(C)-i)/(limit-i),0,1)')
edit(
  'DF(Q,E,this.stickStartX):e',
  'DF(Q,E,this.stickStartX,this.steerTravel):e',
)
edit('e=_B(Q/62,-1,1)', 'e=_B(Q/this.steerTravel,-1,1)')
edit(
  'this.steer*this.knobTravel',
  'this.steer*this.knobTravel/Math.max(1,Math.hypot(this.steer,E))',
)
edit(
  'E*this.knobTravel',
  'E*this.knobTravel/Math.max(1,Math.hypot(this.steer,E))',
)
edit(
  'E=_B(t/62,-1,1);this.steer=',
  'E=_B(t/Math.min(62,this.knobTravel*1.12),-1,1);this.steer=',
)
edit(
  'this.terrain.update(this.renderPos.x,this.renderPos.z)',
  'window.Desert.frameCamera(I,B,t),this.terrain.update(this.renderPos.x,this.renderPos.z)',
)
edit(
  'let t=Math.max(0,this.width/2-12),e=Math.max(-t,Math.min(t,fl*Q*2))',
  'let t=Math.max(0,this.width/2-12-(fl*Q>0?this.reserve:0)),e=Math.max(-t,Math.min(t,fl*Q*2))',
)
// The cockpit mode should never gate wheel contact, the grain emitter or
// the airborne wake. Keep each mode's steering and vehicle tuning unchanged.
edit(
  'this.dust.update(I),this.settings.duneBash){let w=this.vehicle.telemetry;this.grains.update(',
  'this.dust.update(I),!this.choosing){let w=this.vehicle.telemetry;this.grains.update(',
)
edit(
  'M.clearUpdateRanges(),this.cursor<k&&M.addUpdateRange(k*4,(this.limit-k)*4);let U=this.cursor<k?0:k;U<this.cursor&&M.addUpdateRange(U*4,(this.cursor-U)*4),M.needsUpdate=!0',
  'window.Desert.queueGrains(M,k,this.cursor,this.limit)',
)
edit(
  'this.sandSpray.sport=this.dust.sport=this.settings.duneBash',
  'this.sandSpray.sport=this.dust.sport=!0',
)
// Modulate the existing one-shot slide cue. Respect the haptic setting,
// landing priority and the engine's armed/hidden device gates.
edit(
  'dI.update(this.vehicle.telemetry,this.vehicle.wheels,B.throttle,I,this.settings.duneBash)',
  'dI.update(this.vehicle.telemetry,this.vehicle.wheels,B.throttle,I,this.settings.duneBash,Math.min(1,this.vehicle.soil.drag*.52)*Math.min(1,this.vehicle.soil.bank*1.9),this.vehicle.soil.compression,this.vehicle.soil.belly)',
)
edit(
  'update(A,I,g,i,B=!1){if(!this.supported&&!this.actuator()',
  'update(A,I,g,i,B=!1,bite=0,stop=0,skid=0){if(!this.supported&&!this.actuator()',
)
edit(
  'this.sliding=!0,this.bumpTimer=rS,this.fire([15,36,11],Qg.texture));let t=0;for(let E=0;E<I.length',
  'this.sliding=!0,this.bumpTimer=rS,this.fire([Math.round(10+18*bite),36,Math.round(7+9*bite)],Qg.texture,bite));if((stop>.39||skid>.62)&&this.bumpTimer<=0&&!A.airborne&&B&&this.on){this.bumpTimer=rS;this.fire([Math.round(12+17*stop+10*skid)],Qg.texture,Math.min(.92,stop+skid))}if(bite>.15)window.Desert.sustainGrip(this,A,B,bite,Qg.texture);let t=0;for(let E=0;E<I.length',
)
edit(
  'fire(A,I){if(!this.on||document.hidden)return;',
  'fire(A,I,bite=0){if(!this.on||document.hidden)return;',
)
edit(
  'weakMagnitude:B.weak*t,strongMagnitude:B.strong*t',
  'weakMagnitude:B.weak*t+.12*bite,strongMagnitude:B.strong*t+.39*bite',
)
// Retain the numeric HUD elements. Re-parsing their markup and the
// invisible developer panel every frame caused needless style invalidation.
edit(
  enginePart(
    'this.speedEl.innerHTML=',
    'for(let r=0;r<this.bars.length;r++)',
    160,
  ),
  'if(!this.readout){this.readout=document.createElement("b");this.units=document.createElement("small");this.speedEl.replaceChildren(this.readout,this.units)}let value=Math.round(A.speedKph);if(value!==this.lastReading)this.readout.textContent=String(this.lastReading=value);if(this.prevReverse!==s){this.units.textContent=s?"km/h · R":"km/h";this.prevReverse=s}if(this.element.classList.contains("hud-debug")){',
)
edit(
  'rB("phys",String(g.colliders))].join("");let a=',
  'rB("phys",String(g.colliders))].join("")}let a=',
)
// The optional Extreme setting uses its own collision impulse and
// rollover drain. Keep it tougher than normal without a one-hit tow
// from a full-health impact. Explicit damage and repair stay exact.
edit(
  'impact(A,I){return this.damage(Math.max(0,A-2.5)*5,I)}',
  'impact(A,I){return this.damage(Math.min(65,Math.max(0,A-4.5)*3.5),I)}',
)
edit('this.extreme.damage(12*cB,A,!1)', 'this.extreme.damage(8*cB,A,!1)')
// The wear adapter drives one damage display and the shared tow state.
// Extreme Mode still has its original explosion, but the same car and
// recovery clock must be visible from the first frame of the impact.
edit(
  'this.vehicle.setWrecked(!0),this.view.root.visible=!1,this.extremeCollisions.clear()',
  'this.vehicle.setWrecked(!0),this.wear?.meter(this.lastTime),this.extremeCollisions.clear()',
)
edit(
  'this.vehicle.setWrecked(!1),this.recoverVehicle(),this.terrain.update(this.curPos.x,this.curPos.z)',
  'this.vehicle.setWrecked(!1),this.recoverVehicle("tow"),this.terrain.update(this.curPos.x,this.curPos.z),this.wear?.restored()',
)
edit(
  'o={cx:Q,cz:t,lod:-1,edges:"",mesh:null,collider:null},this.chunks.set(E,o)',
  'o=this.towTiles?.chunks.get(E)??{cx:Q,cz:t,lod:-1,edges:"",mesh:null,collider:null},this.chunks.set(E,o)',
)
edit(
  'this.showing=A,this.dwell=hm,this.element.textContent=A.text',
  'this.showing=A,this.dwell=hm,this.element.textContent=window.Desert.driverTip(A)',
)
edit(
  ',this.flagsEl.textContent=a.join("   ")',
  ';let flags=window.Desert.driveFlags(a);if(flags!==this.prevFlags)this.flagsEl.textContent=this.prevFlags=flags',
)
edit(
  'this.countEl.textContent=`${g}/${i}`',
  'let count=`${g}/${i}`;if(count!==this.prevCount)this.countEl.textContent=this.prevCount=count',
)
edit(
  'this.psiEl.textContent=`${Math.round(Q)} psi`,this.psiEl.classList.toggle("is-low",Q<19),',
  'if(this.prevPressure!==Q){this.prevPressure=Q;this.psiEl.textContent=`${Math.round(Q)} psi`;this.psiEl.classList.toggle("is-low",Q<19)}',
)
edit(
  'this.manoeuvre.hidden=!t?.label,t&&(this.gear.textContent=e<0?"R":String(e),',
  'this.manoeuvre.hidden===!!t?.label&&(this.manoeuvre.hidden=!t?.label),t&&(this.prevGear!==e&&(this.prevGear=e,this.gear.textContent=e<0?"R":String(e)),',
)
// The fixed-step controller already records the last contact, normal and
// suspension length. Reuse those values for soil mechanics instead of
// querying the controller a second time and feeding back rendered wheels.
function enginePart(start, end, bound) {
  const i = game.indexOf(start),
    j = game.indexOf(end, i + start.length)
  if (i < 0 || j < i || j - i > bound)
    throw Error('Engine adapter mismatch: ' + start)
  return game.slice(i, j)
}
edit(
  enginePart(
    'for(let w=0;w<this.vehicle.wheels.length;w++){let y=this.visualContacts',
    'if(!this.extreme.destroyed)',
    375,
  ),
  '',
)
edit(
  'let K=0,R=0,f=0;for(let V=0;V<this.wheels.length;V++){let lA=this.controller.wheelIsInContact(V)',
  'this.soil.begin(I,A,B,Q,t,E);let K=0,R=0,f=0;for(let V=0;V<this.wheels.length;V++){let lA=this.wheels[V].contact',
)
const sampleTyre = enginePart(
  'R++;let DA=this.controller.wheelContactPoint(V);',
  'f+=uA}',
  710,
)
edit(
  sampleTyre,
  sampleTyre
    .replace('this.controller.wheelContactPoint(V)', 'this.wheels[V]')
    .replaceAll('DA.x', 'DA.contactX')
    .replaceAll('DA.z', 'DA.contactZ')
    .replace('this.controller.wheelContactNormal(V)', 'this.wheels[V]')
    .replace('eI.y', 'eI.normalY'),
)
edit(
  enginePart(
    'let tA=Math.abs(A.throttle)*(1-Math.min(E/6,1)),SA=this.contactSurfaceHeight[V]',
    '}let q=R>0?f/R:0',
    371,
  ),
  'this.controller.setWheelRadius(V,KQ-this.soil.solve(V,lA,kA))',
)
edit(
  enginePart('if(R>0&&E>.2){let V=1+.3*', 'if(R>0&&g.yawAssist', 390),
  'this.soil.apply();',
)
// Preserve the stock keyboard, joystick and controller transmission.
// Only the two-thumb pedal layout supplies an explicit brake intent.
const shift = enginePart(
  '!wA||A.throttle>.01?(this.stoppedTimer=0',
  ',wA&&(this.reverseRamp>0?',
  260,
)
edit(shift, 'A.buttonBrake===void 0?(' + shift + '):window.Desert.pedalGear(this,A,I,e,R)')
edit(
  'this.controller.setWheelEngineForce(V,lA.driven?z*uA:0)',
  'this.controller.setWheelEngineForce(V,this.soil.drive(V,lA.driven?z*uA*(this.driveHealth??1):0,IA))',
)
edit(
  'I.spin=this.controller.wheelRotation(A)??0',
  'I.spin=this.soil?.wheels[A]?.rotation??this.controller.wheelRotation(A)??0',
)
edit(
  'this.sandSink.fill(0),this.contactSurfaceHeight.fill(0),',
  'this.soil?.reset(),',
)
edit(
  'recover(A="manual"){let I=this.body.translation()',
  'recover(A="manual"){this.soil?.reset();for(let w of this.wheels)w.contact=!1;let I=this.body.translation()',
)
edit(
  'setWrecked(A){if(this.body.setEnabled(!A),',
  'setWrecked(A){this.soil?.reset();if(this.body.setEnabled(!A),',
)
// Replace the rear-only stamp loop but preserve the engine's upload,
// height query, terrain material and Rapier integration points.
const axleStart = game.indexOf(
  'for(let n=0;n<(t?1:2);n++){let r=i[2+n],D=t?i[3]:r;',
)
const axleEnd = game.indexOf(
  'this.uploadTime+=A,a||this.uploadTime>.5)',
  axleStart,
)
const stampStart = game.indexOf(
  'stamp(A,I,g,i,B,Q,t,e,E){let o=Math.round(A/eC)',
  axleEnd,
)
const stampEnd = game.indexOf('heightOffsetAt(A,I){', stampStart)
if (
  axleStart < 0 ||
  axleEnd < axleStart ||
  stampStart < axleEnd ||
  stampEnd < stampStart ||
  stampEnd - axleStart > 4600
)
  throw Error('Expected terrain contact implementation')
edit(game.slice(stampStart, stampEnd), '')
edit(game.slice(axleStart, axleEnd), 'if(')
edit(
  'let n=Math.round((this.cx-MC)/eC),r=Math.round((this.cz-MC)/eC);for(let D of this.changed){let c=D%Cg,h=Math.floor(D/Cg);this.writePixel(D,this.marks.get(or(n+c,r+h)))}',
  'this.changed.flush(this);this.texture.sandRows?.stage();',
)
edit(
  'this.pixels[B]=128+Math.round(i/.12*127),this.pixels[B+1]=Math.round((I?.packed??0)*g*255),this.pixels[B+2]=128+Math.round((I?.dx??0)*127),this.pixels[B+3]=128+Math.round((I?.dz??0)*127)',
  'window.Desert.contactTexel(this.pixels,Cg,A,i,(I?.packed??0)*g)',
)
edit(
  'this.time+=A,this.uniforms.uSandTime.value+=A',
  'this.uniforms.uSandTime.value+=A',
)
edit(
  'this.vehicle.update(w,cB)',
  'this.vehicle.update(w,cB),this.choosing||window.Desert.ruts(cB,w,pQ)',
)
// After a physics step or warp, before any further suspension queries.
edit(
  'this.curPos.set(I.x,I.y,I.z),this.curQuat.set(g.x,g.y,g.z,g.w)',
  'this.curPos.set(I.x,I.y,I.z),this.terrain.rockActivity?.update(this.curPos),this.curQuat.set(g.x,g.y,g.z,g.w)',
)
edit(
  'this.tracks.setSurfacePatch(this.terrain.sand.uPatchArea.value);let n=',
  'this.tracks.setSurfacePatch(this.terrain.sand.uPatchArea.value),window.Desert.drift(I,B,t);let n=',
)
// Avoid reserving unused desktop grain slots on a phone. Leave
// emission rates, ring wrap and the per-quality limits unchanged.
edit('wD=9600,AR=', 'wD=window.Desert.grainCapacity,AR=')
// Keep the fast ballistic highlights as fine grains at close range.
edit(
  'max(.52*pixel,min(aThrow.w,2.15*pixel))',
  'max(.49*pixel,min(aThrow.w,1.39*pixel))',
)
edit('min(7.*pixel, speed*.0022)', 'min(4.25*pixel, speed*.00195)')
// Cycle through grounded contacts so the front axle never starves at
// low emission budgets. A slip or landing still makes the larger rear fan.
edit(
  'c=o[Math.random()*o.length|0],h=c.surfaceSoftness',
  'c=o[this.cursor%o.length],h=c.surfaceSoftness',
)
// The ballistic sheet carries most of the sand. Fine dust entrains at
// a lower speed and rolls out behind the car. Keep the cloud transparent
// enough to read the tyre marks and landing line on a phone.
edit(
  'l+(1.55+(2.8+Math.random()*6.9)*Q)*Math.sqrt(i)',
  'l+(.81+(1.48+Math.random()*4.12)*Q)*Math.sqrt(i)',
)
edit(
  'this.sizes[e]=(1.1+Math.random()*1.03)*(.87+Q*.8)*Math.sqrt(i),this.alphas[e]=(.22+.5*Q)*Math.sqrt(i),this.lifetimes[e]=1.4+Math.random()*.85',
  'this.sizes[e]=(.91+Math.random()*.85)*(.79+Q*.77)*Math.sqrt(i),this.alphas[e]=(.147+.39*Q)*Math.sqrt(i),this.lifetimes[e]=1.2+Math.random()*.74',
)
edit(
  'Object.assign(l,y),this.extreme.destroyed&&(l.contact=!1)',
  'Object.assign(l,y),l.flow=this.vehicle.soil.wheels[w].flow,this.extreme.destroyed&&(l.contact=!1)',
)
edit(
  'this.sizes[e]=(.91+Math.random()*.85)*(.79+Q*.77)*Math.sqrt(i),this.alphas[e]=(.147+.39*Q)*Math.sqrt(i)',
  'this.sizes[e]=(.89+Math.random()*.81)*(.72+Q*.66)*Math.sqrt(i),this.alphas[e]=(.135+.335*Q)*Math.sqrt(i)*(.55+.48*(A.flow??.38))*(A.z>0?.63:1)',
)
edit(
  'attribute float aDense;',
  'attribute float aDense; attribute vec4 aBed; attribute vec2 aExposure; varying vec3 vDustFloor; varying vec4 vDustLight;',
)
edit(
  'uViewport * .41 );',
  'uViewport * .41 ); float span=2.*gl_PointSize*max(.1,-mv.z)/(uViewport*projectionMatrix[1][1]); vDustLight=vec4((mat3(viewMatrix)*uSun).xy,aExposure); vDustFloor=vec3((mat3(viewMatrix)*aBed.xyz).xy*span,aBed.w);',
)
edit(
  'float noise(vec2 p){return texture2D(uNoise, p/128.).r;}',
  wakeGL +
    '\nvarying vec3 vDustFloor; varying vec4 vDustLight; float noise(vec2 p){return texture2D(uNoise, p/128.).r;}',
)
edit(
  'float a=density*vAlpha*mix(1.,.048+.952*screenFade,step(.01,vDense));',
  'float gap=vDustFloor.z+dot(vDustFloor.xy,vec2(c.x,-c.y));float a=density*vAlpha*smoothstep(.005,.255,gap)*mix(1.,.048+.952*screenFade,step(.01,vDense));',
)
edit(
  'gl_FragColor=vec4(uColor*light*pigment + rim,a);',
  'gl_FragColor=vec4(wakePigment(vec2(c.x,-c.y),billow,vDense,uColor,vScatter,vDustLight.xy,vDustLight.z,vDustLight.w),a);',
)
edit('q=(g?1.65:1)*(G?.37:.13)', 'q=(g?1.65:1)*(G?.34:.16)')
edit('(.32+.82*K),q=(g?1.65:1)', '(.52+.64*K),q=(g?1.65:1)')
edit('.005+Math.random()**2*.021', '.0035+Math.random()**2*.014')
edit('2.1+x*(5.8+f*6.1)+e*2.5', '1.4+x*(3.5+f*5.4)+e*3.5')
edit(
  'this.dust.setMaxParticles(I.maxDust)',
  'this.dust.setMaxParticles(Math.max(126,I.maxDust))',
)
edit(
  'this.settings.duneBash&&this.dustColor.lerp(this.airborneColor,',
  'this.dustColor.lerp(this.airborneColor,',
)
// Clear air has no full-screen veil. Weather alone drives long-range
// plumes and ground streaks. The wheel and crest emitters are independent.
edit(
  'Math.max(this.settings.duneBash?.62:0,DG(this.timeOfDay.state.haze))',
  'Math.max(0,this.weather.intensity-.14)*(this.chase.reducedMotion?.16:.82)',
)
edit(
  'uSandTime:{value:0},uContactMap:',
  'uSandTime:{value:0},uStormLift:{value:0},uContactMap:',
)
sharedMaterials(edit, (start, end, replacement) => {
  const from = game.indexOf(start),
    to = game.indexOf(end, from)
  if (from < 0 || to <= from || to - from > 11500)
    throw Error('Unexpected shader boundary ' + start)
  edit(game.slice(from, to), replacement)
})
// The same terrain functions are consumed by the camera, the tyre contacts
// and the fixed-step Rapier heightfield.
edit(
  'pads:jJ(C)}}function N0',
  'hills:window.Desert.sculptedHills(C.sculpted),pads:jJ(C)}}function N0',
)
edit(
  'let i=0;for(let e of og.region.sculpted)i+=VJ(C,A,e.x,e.z,e.angle,e.lengthR,e.widthR,e.height);',
  'let i=og.hills(C,A);',
)
edit(
  'og={region:C,greatDune:C.greatDune,',
  'og={region:C,outer:qB||window.Desert.eventGround||window.Desert.delivery?null:window.Desert.desertField(C.id),ridge:qB||window.Desert.eventGround?null:window.Desert.duneRidge(C),greatDune:C.greatDune,',
)
edit(
  'function R0(C,A){let I=lD(C,A),',
  'function R0(C,A,field){let I=field??lD(C,A),',
)
edit(
  'function U0(C,A){let I=R0(C,A)+K0(C,A).h;',
  'function U0(C,A,field){let floor=R0(C,A,field),I=og.ridge?og.ridge(C,A,floor):floor+K0(C,A).h;',
)
edit(
  'let g=lD(C,A),{presence:i}=K0(C,A),B=',
  'let g=field??lD(C,A),i=og.ridge?og.ridge(C,A):K0(C,A).presence,B=',
)
edit('liwa:{x:-216,z:344,yaw:0', 'liwa:{x:235,z:-345,yaw:0')
// Tint the authored crescent with Liwa's iron sand in all terrain
// resolutions, including the moving patch. Leave the tyre samples alone.
edit(
  'Ei.lerp(Vy,i.greatDune*.5);',
  'Ei.lerp(Vy,i.greatDune*.5);if(g>-22&&g<365&&I>-90&&I<575&&!qB&&!window.Desert.eventGround&&og.region.id==="liwa")Ei.lerp(_y,window.Desert.bowlCover(I,g));',
)
edit(
  'if(qB)return qB.height(C,A,7+I*.64);for(let g of og.pads)',
  `if(qB)return qB.height(C,A,7+I*.64);if(og.region.id==="liwa")I=window.Desert.lip(C,A,I);if((Math.abs(C)>${originalEdge}||Math.abs(A)>${originalEdge})&&og.outer)return og.outer.height(C,A,I);for(let g of og.pads)`,
)
edit(
  'Q=new Fo(I.region,I.duneBash);A.appendChild(Q.element);',
  'Q=new Fo(I.region,I.duneBash);window.Desert.ground=KA;window.Desert.farTile=$y;window.Desert.ghosts=()=>lg("ghost")!=="off";window.Desert.home(Q);',
)
// A tile can be sampled before the mesh exists. Keep bounds, recovery,
// the map and height queries on the same active field across restarts.
edit(
  'update(A,I,g){let i=!1;if(this.returning)this.fade=Math.max(0,this.fade-g/tf),this.fade<=0&&(this.returning=!1);else{let B=Math.max(Math.abs(A),Math.abs(I));this.fade=CB(Bf,Qf,B),this.fade>=1&&(this.returning=!0,i=!0)}return this.element.style.opacity=this.fade.toFixed(3),i}',
  'update(A,I,g){let hit=window.Desert.updateBoundary(this,A,I,g,og.outer);return this.element.style.opacity=this.fade.toFixed(3),hit}',
)
edit(
  'respawnTowardCentre(){let A=this.curPos,I=Math.hypot(A.x,A.z)||1,g=A.x/I,i=A.z/I,B=g*Qk,Q=i*Qk,t=Math.atan2(-g,-i);',
  'get desertField(){return og.outer}respawnTowardCentre(){let {x:B,z:Q,yaw:t}=window.Desert.returnPoint(this.curPos,og.outer);',
)
// The setup cards and pause menu share this list. An older saved circuit
// must not become a fifth destination when switching regions in a drive.
edit('se=[...Ee,...oe]', 'se=Ee')
edit('this.section("Deserts & derby circuits")', 'this.section(hA("Deserts","الصحارى"))')
// Judge the final bank and flag on a physics sample, even at uneven frame rates.
// An event ending mid-frame leaves no leftover steps to run behind the report.
edit('this.accumulator-=cB,Q++}', 'this.accumulator-=cB,Q++;if(this.challenge?.step(cB,B)){this.accumulator=0;break}}')
// Karak's private course uses the existing desert handling and the rock
// palette. Keep it out of free roam, derby, tour and their saved regions.
edit(
  'function No(C,A){return Hg(C)?',
  'function No(C,A){if(window.Desert.delivery)return window.Desert.delivery.start;if(window.Desert.eventGround)return window.Desert.eventGround.start;return Hg(C)?',
)
edit(
  'function fh(C){IS=zB[C]??uo}',
  'function fh(C){IS=zB[C]??uo;if(window.Desert.delivery)IS=window.Desert.deliveryDistrict(IS);if(window.Desert.eventGround)IS={...IS,pois:[],convoys:[],massif:null,sculpted:[]}}',
)
edit('this.syncTransforms(!1),this.settings.duneBash', 'this.syncTransforms(!1),this.wear?.update(cB,A),this.settings.duneBash')
edit('this.damageHud.update(this.extreme.enabled,this.extreme.health,this.extreme.respawnAt,A)', 'this.wear?.meter(A)')
// Give the compositor the countdown on the fatal physics tick. Leave the
// last 3D image in place for this one presentation so terrain streaming,
// effects and GPU submission cannot block the first visible feedback.
// The next frame is already scheduled and both event clocks stay live.
edit(
  'this.lapHud.draw(),Q===Bk&&(this.accumulator=0)',
  'if(this.wear?.towPending){this.wear.towPending=!1;this.accumulator=0;this.karak?.tick(t,Q*cB);this.eventUpdate?.(Q*cB,B);return}this.lapHud.draw(),Q===Bk&&(this.accumulator=0)',
)
edit('placeOnCourse(A,I,g,i,B=0){this.terrain.preload', 'placeOnCourse(A,I,g,i,B=0){this.wear?.reseat();this.terrain.preload')
edit('let B=this.input.gamepad;B.consumePress("lb")', 'let B=this.input.gamepad;this.karak?.change&&!this.photo.active&&B.consumePress("right")&&this.karak.change();B.consumePress("lb")')
edit(
  'function KA(C,A){let I=U0(C,A);',
  'function KA(C,A){return heightWithField(C,A)}' +
    'function heightWithField(C,A,field){if(window.Desert.eventGround)return window.Desert.eventGround.height(C,A,U0);let I=U0(C,A,field);',
)
edit(
  'function DE(C,A){let I=qB?.locate',
  'function DE(C,A){return surfaceWithField(C,A)}' +
    'function surfaceWithField(C,A,field){if(window.Desert.eventGround)return window.Desert.eventGround.surface(C,A);let I=qB?.locate',
)
edit(
  'this.sandSpray.mesh),wg()||this.worldProps.add(Gl()),this.landmarkColliders=wg()?',
  'this.sandSpray.mesh),wg()||window.Desert.eventGround||this.worldProps.add(Gl()),this.landmarkColliders=wg()||window.Desert.eventGround?',
)
edit(
  'this.dayTraffic.group),wg()||this.worldProps.add(Sl())',
  'this.dayTraffic.group),wg()||window.Desert.eventGround||this.worldProps.add(Sl())',
)
edit(
  '):this.worldProps.add(kG())}',
  '):window.Desert.eventGround||this.worldProps.add(kG())}',
)
edit(
  'g=this.derby?oe:Ee;this.picked=g[',
  'g=this.derby?oe:this.karak?["wadi",...Ee]:Ee;this.picked=g[',
)
for (const key of ['dayTraffic', 'wildlife', 'camels', 'convoys']) {
  edit(
    'this.lap||this.' + key + '.update(',
    'this.lap||window.Desert.eventGround||this.' + key + '.update(',
  )
}
edit(
  'this.scatter])B.group.visible=!I',
  'this.scatter])B.group.visible=!I&&!window.Desert.eventGround',
)
edit(
  'Ei.multiplyScalar(.68+E+.24*kg((Math.abs(e)-12)*.24))',
  'window.Desert.eventGround?window.Desert.eventGround.colour(Ei,i.track,i.arc):Ei.multiplyScalar(.68+E+.24*kg((Math.abs(e)-12)*.24))',
)
edit(
  'Sg("mode",this.tour?"tour"',
  'Sg("mode",this.karak?"karak":this.tour?"tour"',
)
edit(
  'this.lap||Sg("mode",A?"sport":"roam")',
  'this.lap||Sg("mode",this.karak?"karak":A?"sport":"roam")',
)
edit(
  'if(this.paused!==g&&',
  'this.karak?.clock(A,g||this.choosing||this.photo.active||document.hidden);if(this.paused!==g&&',
)
edit(
  '&&(this.accumulator+=I);let Q=0,t=0;',
  '&&(!this.karak||this.karak.drive(B))&&(this.accumulator+=I*(this.karak?.scale??1));let Q=0,t=0;',
)
edit(
  'this.hud.update(this.vehicle.telemetry,',
  'this.karak?.tick(t,Q*cB),this.eventUpdate?.(Q*cB,B),this.hud.update(this.vehicle.telemetry,',
)
edit('tour=!lg("mode")||lg("mode")==="tour"', 'tour=!1')
edit(
  'capture(){let A=document.createElement("canvas");A.width=this.canvas.width,A.height=this.canvas.height;let I=A.getContext("2d");return I?(I.drawImage(this.canvas,0,0),am(I,A.width,A.height),new Promise(g=>{A.toBlob(i=>g(i),"image/png")})):new Promise(g=>this.canvas.toBlob(i=>g(i),"image/png"))}',
  'capture(){return window.Desert.photograph(this.canvas,window.Desert.renderer,am)}',
)
edit(
  'this.driveRow.parentElement.after(t.parentElement)',
  't.parentElement.classList.add("ghost-setting"),this.driveRow.parentElement.after(t.parentElement)',
)
edit(
  'if(!this.lap&&this.activePoi===null&&!this.photo.active)',
  'if(!this.lap&&!this.challenge&&!this.karak&&!this.expedition&&!this.sprint?.active&&this.activePoi===null&&!this.photo.active)',
)
// Landmark discovery used to depend on the radio presenter finishing his
// introduction. Record it at the existing point-of-interest arrival instead.
// Each visit loads only IDs from the active region. Do not discard
// already discovered locations in other regions when saving a new one.
edit('function XG(C){try{localStorage.setItem(jG,JSON.stringify({discovered:[...C.discovered]}))}catch{}}',
  'function XG(C){window.Desert.saveDiscoveries(jG,C.discovered)}')
edit(
 'this.activePoi=w.id,this.poiCard.show(w),dI.arrive()',
 'this.activePoi=w.id,this.progress.discovered.has(w.id)||(this.progress.discovered.add(w.id),XG(this.progress)),this.poiCard.show(w),dI.arrive()',
)
edit(enginePart('this.director=new $r(', 'this.chase=new Cr(', 455), '')
edit('subtitles=new Ah;director;', '')
edit('this.subtitles.element,t,this.input.touch.element', 't,this.input.touch.element')
edit('this.renderPos.z,this.subtitles.busy)', 'this.renderPos.z,!1)')
edit('this.director.noteVehicle(a),this.lap&&', 'this.lap&&')
edit('XI(this.settings),this.director.noteVehicle(this.settings.vehicle.body)', 'XI(this.settings)')
edit('this.director.onRollover(),dI.rollover()', 'dI.rollover()')
edit('this.director.onTyrePressure(A),dI.tyres()', 'dI.tyres()')
edit('E&&!this.choosing&&this.director.onWeather(E),this.choosing||this.director.onTimeBand(xp(this.timeOfDay.time)),', '')
edit('!this.choosing&&h.speedKph<4&&h.wheelsOnGround>=3&&h.surfaceSoftness>.3&&this.director.noteBogged(this.settings.tyrePressure),', '')
edit('!this.lap&&!this.choosing&&this.director.update(this.vehicle.telemetry,this.renderPos.x,this.renderPos.z,I),this.subtitles.update(I),', '')
edit('this.director.reset(),this.director.noteRegion(A),', '')
edit(',this.director.onAnimalHit(g)', '')
edit('Jp();Tp();vp();CG();', 'Jp();CG();')
edit(enginePart('var Rp,Fp,fp,mp=', 'function Sl()', 7750), '')
edit(enginePart('function Hp(C){return C==="sand"?', 'function Op()', 6700), '')
edit(
  'this.handleHotkeys();let g=!this.choosing',
  'if(this.highlights?.watch(A,I))return;this.handleHotkeys();let g=!this.choosing',
)
edit(
  'this.settings=Lo(),this.stageLight()',
  'this.settings=Lo(),window.Desert.setup(this.settings),this.stageLight()',
)
edit(
  'this.vehicle.tyreSoftnessScale=SS(this.pressureAxisNow),this.vehicle.applyTuning()',
  'this.vehicle.tyreSoftnessScale=SS(this.pressureAxisNow),window.Desert.tune(this),this.vehicle.applyTuning()',
)
const output = await build({
  entryPoints: ['src/renderer.js'],
  write: false,
  bundle: true,
  format: 'iife',
  target: 'es2022',
  minify: true,
  legalComments: 'eof',
})
const gpu = output.outputFiles[0].text
if (gpu.includes('</script')) throw new Error('HTML script close tag in bundle')
const js = gpu + '\n;' + game
new Script(js, { filename: 'shamal.js' })
write('game.js', js)
const menu = (await build({
  entryPoints: ['src/start.js'], bundle:true, format:'iife',target:'es2022',
  define: { __PHYSICS_BYTES__: String(physics.size) },
  write:false, minify:true, legalComments:'eof',
})).outputFiles[0].text
if (menu.includes('</script') || menu.length>65000) throw Error('Check lightweight menu bundle')
write('start.js',menu)
// Keep the website shell separate from the self-contained offline edition.
const html = fs.readFileSync('index.html', 'utf8').replace(
  '<!-- analytics -->',
  process.env.VERCEL_ENV === 'production'
    ? '<script defer src="/_vercel/insights/script.js"></script>'
    : '',
)
let css =
  read('game.css') +
  fs.readFileSync('src/graphics.css', 'utf8') +
  fs.readFileSync('src/showcase.css', 'utf8') +
  fs.readFileSync('src/karak.css', 'utf8') +
  fs.readFileSync('src/delivery.css', 'utf8') +
  fs.readFileSync('src/driving.css', 'utf8') +
  fs.readFileSync('src/rush.css', 'utf8') +
  fs.readFileSync('src/line.css', 'utf8') +
  fs.readFileSync('src/replay.css', 'utf8') +
  fs.readFileSync('src/sprint.css', 'utf8') +
  fs.readFileSync('src/club.css', 'utf8') +
  fs.readFileSync('src/series.css', 'utf8') +
  fs.readFileSync('src/minimap.css', 'utf8') +
  fs.readFileSync('src/start.css', 'utf8')
// Let the race menu paint without waiting on the full HUD, map and
// workshop stylesheet. The standalone document already has all styles.
const openingCSS = [
  css.slice(0, css.indexOf('/* --- help strip')),
  ...css.match(/@font-face\s*\{[^}]+\}/g),
  '#help{display:none}',
  fs.readFileSync('src/club.css', 'utf8'),
  fs.readFileSync('src/start.css', 'utf8'),
].join('\n')
const critical = (await transform(openingCSS, {loader:'css', minifyWhitespace:true})).code
if(critical.length>32000 || critical.includes('</style')) throw Error('Check opening styles')
write('game.css', css)
write(
  'index.html',
  html
    .replace(
      '<link rel="stylesheet" href="/game.css" />',
      '<link rel="preload" as="image" href="/field/liwa.webp" fetchpriority="low">\n'+
      '<style id="entry-css" data-full="/game.css?v=' + hash(css).slice(0,12) + '">' + critical + '</style>',
    )
    .replace(
      'src="/start.js" data-runtime="/game.js"',
      'src="/start.js?v=' + hash(menu+js).slice(0,12) + '" data-runtime="/game.js?v=' + hash(js).slice(0, 12) + '"',
    ),
)
console.log('Game', js.length, 'bytes')
if (release) {
  const pack = (spec, dir) =>
    Object.fromEntries(
      Object.entries(spec.files).map(([name, [type, length, checksum]]) => {
        const bytes = fs.readFileSync(dir + name)
        if (bytes.length !== length || hash(bytes) !== checksum)
          throw Error('Invalid static asset ' + name)
        return [name, [type, bytes.toString('base64')]]
      }),
    )
  // The standalone bootstrap converts local assets into Blob URLs. It works
  // even with Chrome's file:// origin restrictions and a disconnected device.
  let data = JSON.stringify(pack(manifest, 'base'))
  const encode = (src) =>
    manifest.first + data + manifest.middle + src + manifest.end
  if (hash(encode(read('game.js'))) !== manifest.hash)
    throw Error('Unexpected base release')
  delete manifest.files['/textures/aerial_beach_01-normal.jpg']
  const wasm = fs.readFileSync('dist/launch/drive.wasm')
  manifest.files['/launch/drive.wasm'] = ['application/wasm', wasm.length, hash(wasm)]
  for (const file of fs.readdirSync('assets/strata').sort()) {
    const src = '/textures/' + file
    if (!manifest.files[src]) throw Error('Unexpected rock surface ' + file)
    const bytes = fs.readFileSync('dist' + src)
    manifest.files[src] = ['image/jpeg', bytes.length, hash(bytes)]
  }
  for (const file of fs.readdirSync('dist/field').sort()) {
    const src = '/field/' + file,
      bytes = fs.readFileSync('dist' + src)
    const mime = file.endsWith('.js') ? 'text/javascript'
      : file.endsWith('.glb') ? 'model/gltf-binary'
      : file.endsWith('.webp')
      ? 'image/webp'
      : file.endsWith('.md')
        ? 'text/plain'
        : 'application/octet-stream'
    manifest.files[src] = [mime, bytes.length, hash(bytes)]
  }
  data = JSON.stringify(pack(manifest, 'dist'))
  // Keep one offline file. The game stays dormant until the same explicit
  // vehicle choice that requests the separate runtime on the web.
  manifest.middle = ',' + JSON.stringify(css) + ');</script><script>' + menu + '\n;window.shamalLoad=()=>{\n'
  manifest.end = '\n};' + manifest.end
  const full = encode(js)
  manifest.hash = hash(full)
  write('bundle.json', JSON.stringify(manifest))
  fs.mkdirSync('out', { recursive: true })
  fs.writeFileSync('out/' + manifest.offlineName, full)
  console.log('Self-contained game SHA-256', manifest.hash)
}

// Keep the illustrated log off the game and offline download critical path.
const log = await build({
  entryPoints: ['src/guide.js'],
  bundle: true,
  write: false,
  minify: true,
  target: 'es2020',
})
fs.cpSync('assets/guide', 'dist/guide', { recursive: true })
write(
  'guide.html',
  fs
    .readFileSync('src/guide.html', 'utf8')
    .replace('/* DRIVER LOG */', () => log.outputFiles[0].text),
)
