import * as THREE from 'three';
import {letterPositions} from './letter.mjs';
import {handTone} from './hand-tone.mjs';
import {heldSurface} from './skin.mjs';
import {featureWall} from './wall.mjs';
import { frame } from './timeline.mjs';
import { inputPlate, pooledPlate } from './plates.mjs';

const urls = import.meta.glob('./assets/*', { eager: true, query: '?url', import: 'default' });

export async function loadFilmData() {
  async function fetchAsset(name) {
    const response = await fetch(urls['./assets/' + name]);
    if (!response.ok) throw new Error('Film asset unavailable: ' + name);
    return response;
  }
  await document.fonts.load('450 248px Newsreader', 'L');
  const bitmaps = ['input.png', ...[1, 2, 3, 4].map(i => 'block-' + i + '.png'), ...['a','s','l'].map(c=>'surface-'+c+'.webp')];
  const [info, bytes, images] = await Promise.all([
    fetchAsset('film.json').then(r => r.json()),
    fetchAsset('gestures.bin').then(r => r.arrayBuffer()),
    Promise.all(bitmaps.map(name => fetchAsset(name).then(r => r.blob()).then(b => createImageBitmap(b)))),
  ]);
  return { info, poses: new Uint16Array(bytes), images };
}

const vertexShader = `
attribute vec3 poseS, poseL, colorA, colorS, colorL, glyph;
uniform float asMix, slMix, frontMix, turn, scatter, lettering, gather, pointSize;
varying float edgeFade;
varying vec3 tint;
float noise(float x) { return fract(sin(x) * 43758.5453); }
void main() {
  vec3 pose = mix(mix(position, poseS, asMix), poseL, slMix);
  vec3 color = mix(mix(colorA, colorS, asMix), colorL, slMix);
  pose = mix(pose, position, gather);
  edgeFade = smoothstep(.016,.042,pose.z);
  color = mix(color, colorA, gather);
  float seed = float(gl_VertexID) + 1.;
  float loose = pow(noise(seed * .67), 4.);
  pose.xy += scatter * loose * vec2(noise(seed * .43) - .5, noise(seed * .73) - .5) * .47;
  float angle = turn * (1. - frontMix);
  float z = (.19 * pose.z - .065) * (1. - frontMix);
  vec2 hand = vec2(cos(angle) * pose.x + sin(angle) * z, pose.y + .025 * z);
  vec2 xy = mix(hand, glyph.xy, lettering);
  float sideLight = .96 + .07 * pose.z + .04 * sin(angle) * pose.x;
  tint = mix(color * sideLight, color * .54 + vec3(.44,.36,.27), lettering);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(xy, 0., 1.);
  gl_PointSize = max(1., pointSize * (.72 + .49 * noise(seed)) * mix(1., .52, lettering));
}`;

const fragmentShader = `
uniform float opacity;
varying float edgeFade;
varying vec3 tint;
void main() {
  float r = length(gl_PointCoord - .5);
  if (r > .5) discard;
  gl_FragColor = vec4(tint, opacity * edgeFade * (1. - smoothstep(.32,.5,r)));
}`;

function cloudGeometry(data) {
  const geometry = new THREE.BufferGeometry();
  const count = data.info.points;
  for (const [k, [poseKey, colorKey]] of [['position','colorA'], ['poseS','colorS'], ['poseL','colorL']].entries()) {
    const pos = new Float32Array(count * 3), rgb = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const j = (k * count + i) * 6;
      pos.set([.82 * (data.poses[j] / 65535 - .5), .82 * (.5 - data.poses[j+1] / 65535), data.poses[j+2] / 65535], i * 3);
      const [red,green,blue] = data.poses.subarray(j+3,j+6);
      rgb.set(handTone(red, green, blue).map(value => value / 255), i * 3);
    }
    geometry.setAttribute(poseKey, new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute(colorKey, new THREE.BufferAttribute(rgb, 3));
  }
  const winner = data.info.probabilities.indexOf(Math.max(...data.info.probabilities));
  const letter = data.info.classes[winner].toUpperCase();
  geometry.setAttribute('glyph', new THREE.BufferAttribute(letterPositions(letter, geometry.getAttribute('poseL')), 3));
  return geometry;
}

export function createScene(canvas, data) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: false, alpha: true, powerPreference: 'low-power'});
  renderer.setClearColor(0x151314, 1);
  const stage = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1,1,1,-1,.1,10);
  camera.position.z = 2;
  const field = new THREE.Group();
  stage.add(field);
  const uniforms = Object.fromEntries(['asMix','slMix','frontMix','turn','scatter','lettering','gather','pointSize','opacity']
    .map(name => [name, {value: 0}]));
  const cloud = new THREE.Points(cloudGeometry(data), new THREE.ShaderMaterial({
    vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, transparent: true,
  }));
  cloud.frustumCulled = false;
  field.add(cloud);
  const skins = [0,1,2].map(i=>heldSurface(data,i));
  field.add(...skins);
  const plane = new THREE.PlaneGeometry(1, 1);
  const art = [inputPlate(data.images[0]), ...Array(4).fill(null),
    pooledPlate(data.info.pooled)];
  const plates = art.map((source, i) => {
    if (!source) return null;
    const texture = new THREE.CanvasTexture(source);
    texture.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({
      map: texture, transparent: true, depthTest: false, depthWrite: false,
    }));
    mesh.renderOrder = i + 1;
    field.add(mesh);
    return mesh;
  });

  const wall = featureWall(data.info,data.images.slice(1,5));
  let screenHeight=1;
  let time = 0, qualityRatio = Math.min(devicePixelRatio || 1, 1.5);
  function seek(seconds) {
    time = seconds;
    const f = frame(time);
    const returning = +(f.t >= 21);
    const values = {
      asMix: f.as, slMix: f.sl, frontMix: returning ? 1 - f.gather : f.flatten,
      turn: -.28 + .30 * Math.sin(f.t * Math.PI / 6), scatter: f.drift,
      lettering: f.lettering * (1 - f.gather), gather: f.gather, opacity: 1 - f.input + f.recall,
    };
    for (const [name, value] of Object.entries(values)) uniforms[name].value = value;
    const settled = [Math.max(0,1-3*f.as)*(1-f.drift), Math.max(0,3*f.as-2)*Math.max(0,1-3*f.sl), Math.max(0,3*f.sl-2)*(1-f.input)];
    skins.forEach((mesh,i)=>{
      const amount = returning ? (i===0?Math.max(0,3*f.gather-2)*(1-f.drift):0) : settled[i];
      mesh.visible=amount>0;
      mesh.material.uniforms.strength.value=amount;
      mesh.material.uniforms.angle.value=values.turn*(1-values.frontMix);
    });
    cloud.visible = values.opacity > .001;
    const cuts = [f.input, ...f.block, f.pool, f.recall];
    plates.forEach((mesh, i) => {
      if (!mesh) return;
      mesh.material.opacity = cuts[i] * (1 - cuts[i+1]);
      mesh.visible = mesh.material.opacity > .001;
      // The input and first filter share the same centre on entering the stack.
      mesh.position.x = (i > 0 && i < 5 ? .05 * (1 - cuts[i]) : 0);
    });
    renderer.render(stage, camera);
    wall.draw(renderer,f,screenHeight);
  }

  function resize(w, h) {
    const phone = w < 640, ratio = qualityRatio;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    screenHeight = h; wall.resize(w,h);
    camera.left = -w/2; camera.right = w/2;
    camera.top = h/2; camera.bottom = -h/2;
    camera.updateProjectionMatrix();
    const side = phone ? Math.min(w * 1.04, h * .44) : Math.min(w * .57, h * .86);
    field.scale.setScalar(side);
    field.position.set(phone ? 0 : w * .205, phone ? h * .18 : h * .028, 0);
    uniforms.pointSize.value = side * ratio * .0098;
    seek(time);
  }
  function dispose() {
    wall.dispose();
    for(const skin of skins){skin.geometry.dispose();skin.material.uniforms.photo.value.dispose();skin.material.dispose();}
    for (const mesh of plates.filter(Boolean)) { mesh.material.map.dispose(); mesh.material.dispose(); }
    plane.dispose(); cloud.geometry.dispose(); cloud.material.dispose(); renderer.dispose();
  }
  resize(canvas.clientWidth || 1, canvas.clientHeight || 1);
  return {seek, resize, dispose, setQuality({pixelRatio, detail}) {
    qualityRatio = pixelRatio;
    cloud.geometry.setDrawRange(0, Math.round(data.info.points * detail));
  }};
}
