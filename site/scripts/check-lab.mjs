import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {withPreview} from './preview.mjs';

const temp=await mkdtemp(join(tmpdir(),'asl-fixture-'));
const video=join(temp,'camera.y4m');
const python=process.env.PYTHON || 'python3';
function run(command,args) {
  return new Promise((resolve,reject)=>{
    const child=spawn(command,args,{stdio:'inherit',env:{...process.env,CHROMIUM_PATH:chromium.executablePath()}});
    child.once('error',reject);
    child.once('exit',code=>code===0?resolve():reject(Error(command+' exited with '+code)));
  });
}
try {
  await run(python,['scripts/lab/verify-gallery.py']);
  await run(python,['scripts/lab/make-camera.py',video]);
  await withPreview(async origin=>{
    for(const name of ['browser','browser-fallback'])
      await run(process.execPath,['scripts/lab/'+name+'.mjs',origin+'/lab/',video,'public/lab/samples/own-a-1.png']);
  });
} finally { await rm(temp,{recursive:true,force:true}); }
