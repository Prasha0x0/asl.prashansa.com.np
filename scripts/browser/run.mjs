import {chromium} from 'playwright-core';
import {createServer} from 'node:http';
import {readFile,writeFile} from 'node:fs/promises';
import {join,basename,extname} from 'node:path';
const [directory, result, module = 'compare.mjs'] = process.argv.slice(2);
const types={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.png':'image/png'};
const server=createServer(async(req,res)=>{
  try {
    const name=basename(new URL(req.url,'http://localhost').pathname);
    if (!name) { res.setHeader('Content-Type','text/html'); res.end('<!doctype html><title>Detector comparison</title>'); return; }
    const body=await readFile(join(directory,name));
    res.setHeader('Content-Type',types[extname(name)] || 'application/octet-stream');
    res.end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,
    args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage();
  const origin='http://127.0.0.1:'+server.address().port;
  await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  await page.goto(origin);
  const report=await page.evaluate(async name => (await import('./'+name)).compare(), module);
  await writeFile(result,JSON.stringify({...report,chromium:browser.version()},null,2)+'\n');
} finally { await browser?.close(); server.close(); }
