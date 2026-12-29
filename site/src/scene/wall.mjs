import * as THREE from 'three';

import {mounts} from './mounts.mjs';

export function featureWall(info, images) {
  const room = new THREE.Scene(), camera = new THREE.PerspectiveCamera(49,1,.05,12);
  const groups = info.blocks.map((_,i) => {
    const atlas = document.createElement('canvas');
    atlas.width = images[i].width; atlas.height = images[i].height;
    atlas.getContext('2d').drawImage(images[i],0,0);
    const texture = new THREE.CanvasTexture(atlas);
    texture.minFilter = THREE.LinearFilter; texture.magFilter = THREE.NearestFilter;
    const material = new THREE.ShaderMaterial({
      uniforms: {atlas:{value:texture}, alpha:{value:1}},
      vertexShader: `attribute float light;
        varying float illumination; varying vec2 address;
        void main(){illumination=light;address=uv;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform sampler2D atlas; uniform float alpha;
        varying float illumination; varying vec2 address;
        void main(){float v=texture2D(atlas,address).r;
          gl_FragColor=vec4(vec3(.065,.060,.059)+vec3(.92,.81,.68)*v*illumination,alpha);}`,
      transparent:true, depthWrite:false, side:THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(),material);
    mesh.frustumCulled = false;
    mesh.renderOrder = i;
    room.add(mesh);
    return mesh;
  });
  let width=1,height=1,top=0,phone=false;
  const distance=.5/Math.tan(THREE.MathUtils.degToRad(49/2));

  function resize(w,h) {
    phone = w < 640;
    width=w; top=Math.max(60,h*.10); height=phone?h*.40:h-top-Math.max(64,h*.12);
    const aspect = w/height;
    camera.aspect=aspect; camera.updateProjectionMatrix();
    for (const [layer,mesh] of groups.entries()) {
      const block=info.blocks[layer], coords=[], uv=[], light=[];
      for(const [slot,cell] of mounts(aspect,block.channels,phone).entries()) {
        const channel=block.ranked[slot];
        const cx=cell.x+cell.w/2-aspect/2, cy=.5-cell.y-cell.h/2;
        const depth=slot===0?.04:-.055-((channel*17)%29)/100;
        const perspective=(distance-depth)/distance;
        const size=Math.min(cell.w,cell.h)*perspective*(slot===0?.97:.91);
        const yaw=slot===0?-.06:Math.sin(channel*4.1)*.32;
        const rows=block.channels/8;
        const brightness=slot===0?1:phone?.68:.28+.62*Math.min(1,(cx/aspect+.5)*1.2);
        for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
          const dx=(u-.5)*size;
          coords.push(cx*perspective+Math.cos(yaw)*dx,cy*perspective+(v-.5)*size,depth-Math.sin(yaw)*dx);
          // Inset by half a texel to keep interpolation inside this measured feature map.
          const pad=.5/block.side;
          uv.push((channel%8+pad+u*(1-2*pad))/8,1-(Math.floor(channel/8)+1-pad-v*(1-2*pad))/rows);
          light.push(brightness);
        }
      }
      mesh.geometry.dispose(); mesh.geometry=new THREE.BufferGeometry();
      mesh.geometry.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
      mesh.geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      mesh.geometry.setAttribute('light',new THREE.Float32BufferAttribute(light,1));
    }
  }

  function draw(renderer,f,screenHeight) {
    if (f.t < 11 || f.pool === 1) return;
    // Travel past each array as the next block comes forward on its own plane.
    for (const [i,mesh] of groups.entries()) {
      const entering=f.block[i], leaving=f.block[i+1]??f.pool;
      mesh.visible=entering>0 && leaving<1;
      mesh.material.uniforms.alpha.value=entering*(1-leaving);
      const travel=Math.max(0,Math.min(1,(f.t-11-1.5*i)/1.5));
      mesh.position.set((1-entering)*.12-travel*.033,0,-(1-entering)*.31+leaving*.24);
      mesh.rotation.y=.075*(1-2*travel);
    }
    camera.position.set(.028*Math.sin((f.t-11)*1.1),.01*Math.cos(f.t),distance-.032*(f.t-11)/6);
    camera.lookAt(0,0,0);
    const old=renderer.getViewport(new THREE.Vector4());
    renderer.setViewport(0,screenHeight-top-height,width,height);
    renderer.autoClear=false;
    renderer.clearDepth();
    renderer.render(room,camera);
    renderer.autoClear=true;
    renderer.setViewport(old);
  }
  function dispose(){for(const m of groups){m.geometry.dispose();m.material.uniforms.atlas.value.dispose();m.material.dispose();}}
  return {resize,draw,dispose};
}
