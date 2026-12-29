import {handTone} from './hand-tone.mjs';
import * as THREE from 'three';

// A thin photographic surface closes the gaps between samples when a gesture settles.
export function heldSurface(data,index) {
  const divisions=48, stride=divisions+1;
  const sums=new Float32Array(stride*stride), counts=new Uint16Array(sums.length);
  for(let i=0;i<data.info.points;i++){
    const j=(index*data.info.points+i)*6;
    const key=Math.round(data.poses[j]/65535*divisions)+stride*Math.round(data.poses[j+1]/65535*divisions);
    sums[key]+=data.poses[j+2]/65535; counts[key]++;
  }
  const geometry=new THREE.PlaneGeometry(.82,.82,divisions,divisions);
  const relief=sums.map((v,i)=>counts[i]?v/counts[i]:0);
  geometry.setAttribute('relief',new THREE.BufferAttribute(relief,1));
  const image=data.images[index+5], canvas=document.createElement('canvas');
  canvas.width=image.width;canvas.height=image.height;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(image,0,0);
  const pixels=ctx.getImageData(0,0,image.width,image.height);
  for(let i=0;i<pixels.data.length;i+=4){
    pixels.data.set(handTone(pixels.data[i],pixels.data[i+1],pixels.data[i+2]),i);
  }
  ctx.putImageData(pixels,0,0);
  const photo=new THREE.CanvasTexture(canvas);
  const material=new THREE.ShaderMaterial({
    uniforms:{texel:{value:new THREE.Vector2(1/image.width,1/image.height)},photo:{value:photo},angle:{value:0},strength:{value:0}},
    transparent:true,depthTest:false,depthWrite:false,
    vertexShader:`attribute float relief; uniform float angle; varying vec2 address;
      void main(){address=uv;float z=.19*relief-.065;
        vec3 p=vec3(cos(angle)*position.x+sin(angle)*z,position.y+.025*z,0.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader:`varying vec2 address; uniform sampler2D photo;uniform float strength, angle; uniform vec2 texel;
      void main(){vec4 skin=texture2D(photo,address);float edge=skin.a;
        for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)
          edge=min(edge,texture2D(photo,address+vec2(x,y)*texel*1.5).a);
        if(edge<.12)discard;
        float shade=.93+.11*sin(3.14159*address.x+angle);
        gl_FragColor=vec4(skin.rgb*shade,edge*strength*.91);}`
  });
  const mesh=new THREE.Mesh(geometry,material);mesh.renderOrder=-1;
  return mesh;
}
