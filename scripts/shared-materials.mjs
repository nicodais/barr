import { cutLight } from '../src/cut-light.js'
import { stellar, discUv } from '../src/night.js'
import { transmission } from '../src/plume.js'
import {
  waves,
  sandDomain,
  sheetDomain,
  sheetLift,
  sandSort,
  grains,
  mineralColor,
  mountainColor,
  chassisShade,
  footprintShade,
  brakeReflection,
  atmosphere,
  wornLane,
  skylight,
  lightThroughSand,
  looseSandF90,
} from '../src/surfaces.js'

import { glsl } from '../src/glsl.js'
export function sharedMaterials(edit, section) {
  edit(
    'let Q=B.image.data;for(let e=0;',
    'window.Desert.readSky(B);let Q=B.image.data;for(let e=0;',
  )
  edit(
    'uCirrus:{value:A},uZenith:',
    'uGalaxy:{value:window.Desert.emptySky},uSkyPlate:{value:window.Desert.skyPlate},uCirrus:{value:A},uZenith:',
  )
  edit(
    'uGrainNormal:{value:Pg("dense_sand","normal")}})',
    'uGrainNormal:{value:Pg("dense_sand","normal")},uGrainRough:{value:Pg("dense_sand","roughness")}}),window.Desert.bindSand(B)',
  )
  edit(
    'this.mesh.geometry=hR(A),this.region=A',
    'this.mesh.geometry=window.Desert.massif(A),this.region=A',
  )
  // A panorama wrap can look like an enormous texture derivative at
  // the seam. Select the native mip explicitly on both backends.
  edit(
    'texture2D(uCirrus, vec2(u * .94, v)).r',
    'textureLod(uCirrus, vec2(u * .94, v), 0.).r',
  )
  edit(
    'texture2D(uCirrus, vec2(.94 + u * .94, v)).r',
    'textureLod(uCirrus, vec2(.94 + u * .94, v), 0.).r',
  )
  edit(
    'uniform float uLocalPatch, uContactSize;\n        vec2 contactUV',
    `uniform float uContactSize;
        uniform sampler2D uTreadField,uWindNoise,uSandNormal;
        uniform vec4 uTreadBox,uTruck;
        uniform vec2 uWind;
        ${glsl(sheetDomain, [])}
        ${glsl(sheetLift, [])}
        vec2 contactUV`,
  )
  edit(
    'if(uLocalPatch>.5) transformed.y+=contactHeight((modelMatrix*vec4(position,1.0)).xz);',
    `#if SHAMAL_PATCH
        {
          vec2 site=(modelMatrix*vec4(position,1.)).xz;
          float h=contactHeight(site);
          float moved=(textureLod(uTreadField,site*uTreadBox.z,0.).r*255.-128.)*(.12/127.);
          moved+=max(0.,moved-.074)*2.;
          vec2 edge=abs(site-uTreadBox.xy);
          float amount=uTreadBox.w*(.53+.33*smoothstep(.012,.098,moved))*smoothstep(.002,.016,abs(moved))*(1.-smoothstep(4.8,8.4,max(edge.x,edge.y)));
          float cut=mix(h,moved,amount);
          vec2 axis=vec2(dot(site,uWind),dot(site,vec2(-uWind.y,uWind.x)));
          vec4 layer=textureLod(uWindNoise,axis*vec2(.008,.018),0.);
          float sheet=textureLod(uSandNormal,sheetUV(axis,layer),1.).b;
          transformed.y+=cut+bedRise(length(site-uTruck.xz),cut,layer,sheet);
        }
        #endif
`,
  )
  edit(
    'attribute vec3 aRidge;\n      varying vec3 vRidge, vNormal, vRay;',
    'attribute vec4 aRidge;\n      varying vec4 vRidge; varying vec3 vNormal, vRay;',
  )
  edit(
    'varying vec3 vRidge, vNormal, vRay;',
    'varying vec4 vRidge; varying vec3 vNormal, vRay;',
  )
  const mountains = glsl(mountainColor, [
    'ridge',
    'mineral',
    'sand',
    'N',
    'dark',
    'ochre',
    'slope',
    'crosshill',
    'face',
  ])
  section(
    '      uniform float uVisibility;\n      void main(){\n        vec3 n=normalize(vNormal);',
    '        #include <colorspace_fragment>',
    `      uniform float uVisibility;
      uniform sampler2D uRavines;
      ${mountains}
      void main(){
        gl_FragColor=vec4(ridgeHaze(normalize(vRay),vNormal,vRidge.xyz,texture2D(uRavines,vRidge.wz).rgb,uSun,uFog,uVisibility),1.);
`,
  )
  const hdr = glsl(skylight, ['source', 'film', 'tones', 'lit'])
  const scatter = glsl(lightThroughSand, ['bounce', 'sheen'])
  const air = glsl(atmosphere, [
    'warmth',
    'air',
    'top',
    'horizon',
    'c',
    'light',
    'cloudBase',
    'cloudLit',
  ])
  section(
    '  void main() {\n    vec3 dir = normalize(vDirection);\n    float h = max(dir.y, 0.);',
    '    #include <colorspace_fragment>',
    `  uniform sampler2D uSkyPlate,uGalaxy;
  ${glsl(discUv, ['across', 'up'], ['q'])}
  ${glsl(stellar, ['hash', 'rand', 'pick', 'tone', 'highlight', 'light', 'space', 'layer', 'band', 'halo', 'moon', 'c'], ['pos', 'cell', 'c0'])}
  ${hdr}
  ${air}
  void main() {
    vec3 dir=normalize(vDirection);
    vec3 color=desertAir(dir,uSunDirection,uSunColor,uZenith,uDistantFog,cirrus(dir),uHaze,uNight);
    vec2 skyUV=vec2(.6+(atan(dir.z,dir.x)-atan(uSunDirection.z,uSunDirection.x))/6.2831853,min(.972,1.-asin(clamp(dir.y,0.,1.))*.63661977));
    color=skyRadiance(color,texture2D(uSkyPlate,skyUV).rgb,uSunDirection,dir,uNight,uHaze);
    if(uNight>.32){
      vec2 galaxyUV=dir.xz*.5/(1.+max(0.,dir.y))+.5;
      vec3 stars=texture2D(uGalaxy,galaxyUV).rgb;
      float lunar=textureLod(uGalaxy,moonCoord(dir,uSunDirection),0.).r;
      color=heavens(color,stars,lunar,dir,uSunDirection,uNight,cirrus(dir),uHaze);
    }
    #ifndef TONE_MAPPING
      color=mix(color,uHazeColor*vec3(.37,.20,.1)*(1.-uNight*.94),smoothstep(0.,.11,-dir.y));
    #endif
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #ifdef TONE_MAPPING
      float veil=(1.-smoothstep(-.015,.049,dir.y)) * smoothstep(.009,.025,length(dir-uSunDirection));
      gl_FragColor.rgb=mix(gl_FragColor.rgb,uDistantFog,veil);
    #endif
`,
  )
  // The two meshes already have distinct cache keys. Specialize them at
  // link time so the outer terrain never binds the tyre maps, and the
  // near surface has no discard instruction for the overlapping seam.
  edit(
    'i.customProgramCacheKey=()=>"shamal-loose-sand-v5-"+C',
    'i.defines.SHAMAL_PATCH=C?1:0,i.customProgramCacheKey=()=>"shamal-loose-sand-v6-"+C',
  )
  edit(
    'Object.assign(B.uniforms,g,{uLocalPatch:{value:C?1:0},uSandColor:',
    'if(g.uTrail)B.defines.SHAMAL_WADI=1;Object.assign(B.uniforms,g,{uSandColor:',
  )
  edit(
    'if(uPatchArea.w>.5 && uLocalPatch<.5 && max(patchOffset.x,patchOffset.y)<uPatchArea.z-.35) discard;',
    `#if !SHAMAL_PATCH
        if(uPatchArea.w>.5 && max(patchOffset.x,patchOffset.y)<uPatchArea.z-.35) discard;
        #endif`,
  )
  const trail = glsl(wornLane, ['shade'])
  const ripple =
    glsl(sandSort, []) +
    '\n' +
    glsl(sandDomain, []) +
    '\n' +
    glsl(sheetDomain, []) +
    '\n' +
    glsl(waves, [], ['dx', 'dy', 'slope', 'gradient', 'safe'])
      .replaceAll('dpdx(', 'dFdx(')
      .replaceAll('dpdy(', 'dFdy(')
  const fine = glsl(grains, ['halfway', 'facet'])
  const tint = glsl(mineralColor, [
    'mineral',
    'pale',
    'patina',
    'coat',
    'moved',
    'shadow',
  ])
  edit(
    'uniform float uLocalPatch,uContactSize,uSandTime;',
    `uniform float uContactSize,uSandTime,uStormLift,uVeilScale;
        uniform sampler2D uReliefMap,uWindNoise,uScatterShade,uGrainRough,uTreadField;
        uniform vec4 uTreadBox,uCastU,uCastV,uWheelX,uWheelZ,uWheelShade,uWheelAxis;
        uniform sampler2D uBodyMap;
        uniform vec4 uScatterBounds;
        ${scatter}
        uniform vec4 uReliefArea;
        #ifdef SHAMAL_WADI
        uniform sampler2D uTrail;
        ${trail}
        #endif
        #if SHAMAL_PATCH
        uniform vec4 uBrakeOrigin,uBrakeSide,uBrakeBack;
        ${glsl(brakeReflection, ['d', 'source', 'beam'])}
        ${glsl(cutLight, ['slope'], [], ['h', 'y'])}
        ${fine}
        #endif
        ${ripple}
        ${tint}`,
  )
  section(
    '        vec4 contactSample=texture2D(uContactMap,contactUV(vSandWorld.xz));',
    '        if(uLocalPatch>.5) {\n          vec2 rutSlope=',
    `        vec2 p=vSandWorld.xz;
        #if SHAMAL_PATCH
        vec2 limits=abs(p-uTreadBox.xy);
        vec4 contactSample=textureLod(uContactMap,contactUV(p),0.);
        vec4 fineTrack=vec4(.502,0.,.502,.502);
        if(uTreadBox.w>0. && max(limits.x,limits.y)<9.6) fineTrack=textureLod(uTreadField,p*uTreadBox.z,0.);
        float fresh=uTreadBox.w*(1.-smoothstep(6.2,9.6,max(limits.x,limits.y)))
          *smoothstep(.006,.07,abs(fineTrack.r-.502)+fineTrack.g+length(fineTrack.ba-.502));
        float packed=mix(contactSample.g,fineTrack.g,fresh);
        float rutHeight=mix(contactSample.r,fineTrack.r,fresh*.82);
        #else
        const float packed=0.,rutHeight=.502;
        #endif
        vec2 side=vec2(-uWind.y,uWind.x);
        vec2 st=vec2(dot(p,uWind),dot(p,side));
        vec2 sandUV=st*.089+vec2(.31,.63),grainUV=st*.49;
        vec4 bedTexel=texture2D(uSandColor,sandUV);
        vec4 grainTexel=texture2D(uGrainNormal,grainUV);
        float luminance=dot(bedTexel.rgb,vec3(.29,.58,.13));
        #ifdef SHAMAL_COMBINED
          float grit=grainTexel.b,bedRough=bedTexel.a,grainRough=grainTexel.a;
        #else
          float grit=dot(texture2D(uGrainColor,grainUV).rgb,vec3(.29,.58,.13));
          float bedRough=texture2D(uSandRough,sandUV).r,grainRough=texture2D(uGrainRough,grainUV).r;
        #endif
        vec4 layerBed=texture2D(uWindNoise,st*vec2(.008,.018));
        vec4 layerBank=texture2D(uWindNoise,st*vec2(.087,.047));
        vec4 terrainCover=texture2D(uReliefMap,(p-uReliefArea.xy)*uReliefArea.z);
        vec2 soilType=sorting(p,uTruck.xz,terrainCover.ba,layerBed,layerBank);
        vec2 domain=flowUV(st,layerBed,layerBank);
        vec3 formData=texture2D(uSandNormal,domain).rgb;
        vec3 planeN=normalize(vSandSmooth);
        vec3 sheetData=texture2D(uSandNormal,sheetUV(st,layerBed)).rgb;
        vec4 driftField=swells(st,layerBed,layerBank,domain,formData,sheetData,dot(planeN.xz,uWind),length(planeN.xz),soilType.x);
        float crossSlope=driftField.w;
        vec2 stampUV=(p-uScatterBounds.xy)*uScatterBounds.z;
        float stampEdge=max(abs(stampUV.x-.5),abs(stampUV.y-.5));
        vec2 pen=vec2(0.);
        if(stampEdge<.495) pen=textureLod(uScatterShade,stampUV,0.).rg*(1.-smoothstep(.40,.495,stampEdge));
        vec3 duneN=normalize(vSandSmooth);
        float footprint=1.-smoothstep(.055,.49,fwidth(st.y));
        float veil=0.;
        if(uStormLift>.0001){
        float flow=st.x-uSandTime*3.65;
        float lane=st.y+.94*(sandNoise(vec2(flow*.19,st.y*.48))-.5);
        float drift=sandNoise(vec2(flow*.88-uSandTime*.73,lane*6.1));
        float gust=sandNoise(vec2(st.x*.131-uSandTime*.335,st.y*.33));
        float blown=sandNoise(vec2(flow*.46,lane*1.26));
        float front=smoothstep(.4,.83,gust*.47+blown*.53);
        veil=uStormLift*front*(.15+.85*smoothstep(.2,.85,drift*.71+.29*blown))*footprint;
        }
        driftField.w=veil;
        float shade=terrainCover.r*uReliefArea.w;
        vec4 quartzMix=vec4(0.,0.,1.,0.);
        #if SHAMAL_PATCH
        vec4 gritLight=mineralGrain(texture2D(uWindNoise,st*vec2(.87,1.095)),texture2D(uWindNoise,p*3.71),normalize(vSandWorld-cameraPosition),uSunDirection,duneN,packed,shade);
        quartzMix=mix(gritLight,quartzMix,smoothstep(8.,16.,length(p-uTruck.xz)));
        #endif
        diffuseColor.rgb=(1.-.44*terrainCover.g)*quartzMix.z*ochre(diffuseColor.rgb,driftField,uSunDirection,duneN,luminance,grit,packed,shade,soilType);
        diffuseColor.rgb*=(1.-pen.r*.57)*(1.-pen.g*uScatterBounds.w*.59)*(1.-.22*packed*smoothstep(.51,.73,1.-rutHeight));
        #ifdef SHAMAL_WADI
        diffuseColor.rgb*=wornLane(texture2D(uTrail,p/512.+.5).rg,driftField,grit);
        #endif
        #if SHAMAL_PATCH
        if(fresh>.001 && max(limits.x,limits.y)<9.55 && uSunDirection.y>.008) {
          vec2 stepToSun=uSunDirection.xz;
          vec4 cut=vec4(fineTrack.r,
              textureLod(uTreadField,(p+.08*stepToSun)*uTreadBox.z,0.).r,
              textureLod(uTreadField,(p+.20*stepToSun)*uTreadBox.z,0.).r,
              textureLod(uTreadField,(p+.40*stepToSun)*uTreadBox.z,0.).r);
          diffuseColor.rgb*=mix(1.,cutLight(cut,uSunDirection,planeN,shade),fresh);
        }
        diffuseColor.rgb*=1.+.26*smoothstep(.503,.79,rutHeight);
        #endif
        \x60).replace("#include <normal_fragment_maps>", \x60#include <normal_fragment_maps>
        vec2 relief=(grainTexel.xy-.5)*.275;
        vec2 gradient=(uWind*(relief.x-driftField.y)+side*(relief.y-crossSlope))*(1.-smoothstep(32.,117.,length(vSandWorld-cameraPosition)))*(1.-.8*packed)+quartzMix.xy;
        vec3 sandN=normalize(duneN+vec3(gradient.x,0.,gradient.y));
`,
  )
  edit(
    'if(uLocalPatch>.5) {\n          vec2 rutSlope=',
    '#if SHAMAL_PATCH\n        {\n          vec2 rutSlope=',
  )
  edit(
    'normal = normalize((viewMatrix * vec4(sandN, 0.0)).xyz);',
    '#endif\n        normal = normalize((viewMatrix * vec4(sandN, 0.0)).xyz);',
  )
  edit(
    'vec2 rutSlope=vec2(contactHeight(p+vec2(.125,0))-contactHeight(p-vec2(.125,0)),contactHeight(p+vec2(0,.125))-contactHeight(p-vec2(0,.125)))/.25;',
    'vec2 rutSlope=(128.-contactSample.ba*255.)*(.5/127.)*smoothstep(0.,2.,uPatchArea.z-max(patchOffset.x,patchOffset.y));',
  )
  edit(
    'cos(treadPhase)*(tyreDirection*52.0+tyreAcross*cos(tyreCross*18.0)*19.8)*.004*packed*treadFade',
    '(-rutSlope-(fineTrack.ba*255.-128.)*(.82/127.))*fresh',
  )
  edit(
    'clamp(0.72 + texture2D(uSandRough, sandUV).r * 0.26, 0.78, 1.0)',
    'clamp(.54+bedRough*.24+grainRough*.23-.126*packed,.50,1.)',
  )
  edit('uSheen * 0.14;', 'uSheen * 0.041;')
  edit(
    'reflectedLight.directSpecular *= .22;',
    `reflectedLight.directSpecular *= ${looseSandF90};`,
  )
  edit(
    'reflectedLight.indirectSpecular *= .48;',
    'reflectedLight.indirectSpecular *= .295;',
  )
  const undercar = glsl(chassisShade, ['delta'], ['right', 'q', 'span'])
  section(
    '        float driveShadow(vec3 world) {',
    '          return 1. - shade;',
    `        ${undercar}
        ${glsl(footprintShade, ['delta']).replace(/float (dx|dz|crossTyre|radius2|halo|contact)=/g, 'vec4 $1=')}
        ${glsl(transmission, [])}
        float driveShadow(vec3 world,float mountain,vec3 sandNormal) {
          vec3 v=world-uTruck.xyz;
          vec2 lightPlane=vec2(dot(v,uCastU.xyz),dot(v,uCastV.xyz));
          float range2=dot(v,v);
          bool projects=uCastV.w>0. && max(abs(lightPlane.x),abs(lightPlane.y))<.5;
          float gain=1.;
          if(uVeilScale>0.&&range2<529.){
            vec3 haze=textureLod(uBodyMap,lightPlane*uVeilScale+.5,0.).gba;
            gain=cloudShadow(haze,dot(v,uSunDirection),length(v),dot(sandNormal,uSunDirection),mountain);
          }
          if(!projects && range2>=16.)return gain;
          float mask=0.;
          if(projects)mask=textureLod(uBodyMap,lightPlane+.5,0.).r*uCastV.w;
          float shade=1.-gain*undercar(world,uTruck,uHeading,uSunDirection,mask,uCastU.w,mountain)
           *shoe(world,uTruck,uWheelX,uWheelZ,uWheelShade,uWheelAxis);
`,
  )
  edit(
    'outgoingLight *= driveShadow(vSandWorld);',
    `outgoingLight+=vec3(.049,.026,.011)*veil*(1.-packed)*smoothstep(-.15,.15,uSunDirection.y);
        outgoingLight+=vec3(1.,.79,.445)*quartzMix.w*(1.-.6*pen.g)*(1.-.56*pen.r);
        outgoingLight+=sandScatter(-viewDir,sandN,uSunDirection,shade,packed,driftField.x,duneN,terrainCover.g,vColor.rgb)*(1.-pen.g*.6)*(1.-.56*pen.r);
        outgoingLight *= driveShadow(vSandWorld,shade,sandN);
        #if SHAMAL_PATCH
        outgoingLight+=stopLamps(vSandWorld,sandN,uBrakeOrigin,uBrakeSide,uBrakeBack);
        #endif
`,
  )
}
