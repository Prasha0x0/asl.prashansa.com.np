// Writes dist/licenses.txt: the copyright notices and full licence texts of the fonts and libraries that the built pages carry.
// use: npm run build (it runs this script)
import { readFile, writeFile } from 'node:fs/promises';

const parts = [
  ['Newsreader (font, subset)', '@fontsource-variable/newsreader'],
  ['Manrope (font, subset)', '@fontsource-variable/manrope'],
  ['three.js', 'three'],
];
let out = '';
for (const [name, pkg] of parts) {
  const { version } = JSON.parse(await readFile(`node_modules/${pkg}/package.json`, 'utf8'));
  const licence = (await readFile(`node_modules/${pkg}/LICENSE`, 'utf8')).trim();
  if (!/copyright/i.test(licence)) throw new Error(`${pkg}: the licence file has no copyright notice`);
  out += `${name}\n${pkg} ${version}\n${'='.repeat(72)}\n\n${licence}\n\n\n`;
}
const mit = await readFile('../LICENSE','utf8');
out += 'ONNX Runtime Web 1.22.0\n' + mit.replace(/^Copyright .*$/m, 'Copyright (c) Microsoft Corporation. All rights reserved.') + '\n';
out += 'MediaPipe Tasks Vision and Hand Landmarker (Google)\n' + await readFile('../licenses/Apache-2.0.txt','utf8') + '\n';
out += 'Ultralytics YOLOv8n hand detector\n' + await readFile('../licenses/AGPL-3.0.txt','utf8') + '\n';
await writeFile('dist/licenses.txt', out);
console.log(`dist/licenses.txt: ${parts.length+3} notices`);
