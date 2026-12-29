// The probe reader is part of the lab. These two files load after a camera request.
import {copyFile, mkdir, stat} from 'node:fs/promises';
const dest = new URL('../dist/models/', import.meta.url);
await mkdir(dest, {recursive:true});
for (const name of ['hand-detector.onnx','hand_landmarker.task']) {
  const input = new URL('../../models/'+name, import.meta.url);
  if ((await stat(input)).size >= 25*1024*1024) throw Error(name+' exceeds the asset limit');
  await copyFile(input, new URL(name,dest));
}
