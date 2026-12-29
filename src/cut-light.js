// Cast the sun across the lip of a rut. Local heights are world-vertical,
// including the expanded range at a compressed bow. The terrain plane
// accounts for cross-slope: a slide across the face of a dune should cast
// differently from the same track on a level pan. No second shadow map.
export const cutLight = `fn cutLight(cut:vec4f,ray:vec3f,ground:vec3f,shelter:f32)->f32{
 let h=(cut*255.-vec4f(128.))*(.12/127.);
 let y=h+max(h-vec4f(.074),vec4f(0.))*2.;
 let rate=dot(ground,ray)/max(ground.y,.23);
 let slope=(y.yzw-vec3f(y.x))*vec3f(12.5,5.,2.5);
 let skyline=max(slope.x-.04,max(slope.y-.02,slope.z-.015));
 let fall=smoothstep(-.068,.092,skyline-rate);
 let direct=smoothstep(.01,.16,rate)*smoothstep(.008,.14,ray.y);
 return 1.-.44*direct*fall*(1.-.83*shelter);
}`
