"""Measure distinct Three.js buffers attached to a live scene at the finish.
A geometry reused by several draws is attributed to its first owner. No
objects or array references are retained after the snapshot.
"""
import json

def snapshot(page, folder, tag):
    rows=page.evaluate("""()=>{
      const g=game, scene=g.rig.scene, seen=new Set(),rows=[]
      const keys=new Map()
      for(const key of Object.keys(g)){
        const v=g[key]
        if(!v || typeof v!=='object')continue
        if(v.isObject3D)keys.set(v,key)
        for(const prop of ['root','group','mesh'])if(v[prop]?.isObject3D)keys.set(v[prop],key+'.'+prop)
      }
      function read(attr){
        const b=attr?.array?.buffer
        if(!b||seen.has(b))return 0
        seen.add(b)
        return b.byteLength
      }
      for(const [id,parent] of scene.children.entries()){
        parent.traverse(o=>{
          const geo=o.geometry
          if(!geo)return
          const fields={index:read(geo.index),matrices:read(o.instanceMatrix),tints:read(o.instanceColor)}
          for(const name in geo.attributes)fields[name]=read(geo.attributes[name])
          const bytes=Object.values(fields).reduce((a,b)=>a+b,0)
          if(bytes>0)rows.push({id,root:keys.get(parent)||parent.name||parent.type,name:keys.get(o)||o.name||geo.type,
            parent:o.parent?.name,material:o.material?.name||o.material?.type,
            color:o.material?.vertexColors,maps:Object.keys(o.material||{}).filter(k=>o.material[k]?.isTexture),
            vertices:geo.attributes.position?.count,fields,bytes})
        })
      }
      return rows.sort((a,b)=>b.bytes-a.bytes)
    }""")
    (folder/f'geometry-{tag}.json').write_text(json.dumps(rows))
    print('Scene array storage',round(sum(row['bytes'] for row in rows)/1048576,2),'MiB',flush=True)
