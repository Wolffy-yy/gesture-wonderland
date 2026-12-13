import * as THREE from 'three';

export function ornaments(build) {
  const object = new THREE.Group();
  const shapes = new Map(), materials = new Map(), flames = [], updaters = [], extras = [];
  const mesh = (key, create, x, y, z, color, intensity = .08, options = null) => {
    if (!shapes.has(key)) shapes.set(key, create());
    // 附加材质参数并入 key，相同外观继续合批，不同光泽不会互相覆盖。
    const { key: styleKey, ...rest } = options || {};
    const style = color + intensity + (styleKey || (options ? Object.keys(rest).sort().join('|') : ''));
    if (!materials.has(style)) materials.set(style, new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: intensity, roughness: .58, metalness: .12, ...rest,
    }));
    const child = new THREE.Mesh(shapes.get(key), materials.get(style));
    child.position.set(x,y,z);
    object.add(child);
    return child;
  };
  build({
    mesh, flames,
    onTick:fn=>updaters.push(fn),
    extra:child=>{extras.push(child);object.add(child);},
    orb(x,y,z,r,color,glow,options) {
      const child = mesh('orb',()=>new THREE.SphereGeometry(1,16,12),x,y,z,color,glow,options);
      child.scale.setScalar(r);
      return child;
    },
    box(x,y,z,w,h,d,color,glow,options) {
      const child = mesh('box',()=>new THREE.BoxGeometry(1,1,1),x,y,z,color,glow,options);
      child.scale.set(w,h,d);
      return child;
    },
  });
  const appearUniform={ value:0 };
  for(const material of materials.values()){
    const grain=material.userData.grain??0;
    const surface=material.userData.surface;
    material.customProgramCacheKey=()=>`ornament-${grain}-${surface}`;
    material.onBeforeCompile=shader=>{
      shader.uniforms.uAppear=appearUniform;
      shader.vertexShader='uniform float uAppear;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\ntransformed *= uAppear;',
      );
      if(!grain) return;
      shader.vertexShader='varying vec3 vCrumbPosition;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\nvCrumbPosition=position;',
      );
      shader.fragmentShader=`varying vec3 vCrumbPosition;
        float crumb(vec3 p){
          vec3 cell=floor(p), f=fract(p);
          f=f*f*(3.-2.*f);
          vec4 h=fract(sin(vec4(0.,1.,57.,58.)+dot(cell,vec3(1.,57.,113.)))*43758.5453);
          vec4 k=fract(sin(vec4(113.,114.,170.,171.)+dot(cell,vec3(1.,57.,113.)))*43758.5453);
          return mix(mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y),mix(mix(k.x,k.y,f.x),mix(k.z,k.w,f.x),f.y),f.z);
        }
      `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        float grain=${surface==='bark'
          ? 'crumb(vCrumbPosition*vec3(103.,7.,103.))*.66+crumb(vCrumbPosition*vec3(39.,3.,39.))*.34'
          : surface==='paper'
            ? 'crumb(vCrumbPosition*145.)*.64+crumb(vCrumbPosition*28.)*.36'
            : 'crumb(vCrumbPosition*69.)*.69+crumb(vCrumbPosition*18.)*.31'};
        diffuseColor.rgb*=1.+(grain-.56)*${grain.toFixed(3)};
        ${surface==='bark' ? 'diffuseColor.rgb *= .58+.69*smoothstep(.17,.73,grain);' : ''}
        ${surface==='sponge' ? 'float seam=pow(.5+.5*cos(vCrumbPosition.y*38.),19.); diffuseColor.rgb*=1.0-seam*.085;' : ''}
      `);
    };
  }
  const batches=new Map();
  const facing=object.children.filter(child=>child.userData.faceViewer);
  const animated=new Set([...flames.map(([flame])=>flame),...facing]);
  for(const child of [...object.children]){
    if(animated.has(child) || child.userData.noBatch) continue;
    const key=child.geometry.id+':'+child.material.id;
    if(!batches.has(key)) batches.set(key,[]);
    batches.get(key).push(child);
    object.remove(child);
  }
  for(const batch of batches.values()){
    const {geometry,material}=batch[0];
    const instances=new THREE.InstancedMesh(geometry,material,batch.length);
    batch.forEach((child,index)=>{
      child.updateMatrix();
      instances.setMatrixAt(index,child.matrix);
    });
    instances.instanceMatrix.needsUpdate=true;
    instances.computeBoundingSphere();
    object.add(instances);
  }
  const flameScales=flames.map(([flame])=>flame.scale.y);
  return {
    object,
    tick(time, weight) {
      // 装饰从进入主题起就参与绘制，只是缩放为 0 看不见。
      // 这样着色器、实例缓冲在首帧就准备好，第一次聚合不会再卡一下。
      const shown = weight > .42;
      appearUniform.value = shown ? THREE.MathUtils.smoothstep(weight,.42,.99) : 0;
      // 火焰、树顶星这类独立装饰只在完全聚合时出现：
      // 爆散一开始（weight 刚开始下降）就立即消失，不会留着蜡烛。
      const solid = weight > .96;
      for (const child of extras) child.visible = solid;
      if (!solid) return;
      for(const child of facing) child.rotation.y=-(object.parent?.rotation.y??0)+Math.sin(time*.65)*.16;
      flames.forEach(([flame,i],index)=>{
        flame.scale.y=flameScales[index]*(.92+.13*Math.sin(time*10+i*4)+.08*Math.sin(time*17+i));
        flame.rotation.z = .15*Math.sin(time*8+i);
      });
      for(const update of updaters) update(time);
    },
    dispose() {
      for(const child of object.children) if(child.isInstancedMesh) child.dispose();
      for(const shape of shapes.values()) shape.dispose();
      for(const material of materials.values()) material.dispose();
      for(const child of extras) {
        child.geometry?.dispose();
        child.material?.map?.dispose();
        child.material?.dispose();
      }
    },
  };
}

export function makeLathe(profile, segments=92) {
  return new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),segments);
}

export function pipedCream(){
  const geometry=makeLathe([[0,0],[.69,0],[.91,.13],[.87,.37],[.72,.54],[.59,.69],[.39,.78],[.19,.98],[0,1.08]],32);
  const position=geometry.attributes.position;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    const flute=.91+.15*Math.cos(Math.atan2(z,x)*8+y*4.6);
    position.setXYZ(i,x*flute,y,z*flute);
  }
  geometry.computeVertexNormals();
  return geometry;
}
