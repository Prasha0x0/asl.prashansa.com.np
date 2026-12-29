// Local verification server for a finished static build.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
const root=resolve(process.argv[2]), port=Number(process.argv[3]||4173);
const mime={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm','.css':'text/css','.png':'image/png','.json':'application/json','.woff2':'font/woff2'};
createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const path=resolve(root,'.'+decodeURIComponent(url.pathname)+(url.pathname.endsWith('/')?'index.html':''));
  if(!path.startsWith(root+sep)){res.writeHead(403).end();return;}
  const lab=['/lab/','/lab/index.html'].includes(url.pathname);
  res.setHeader('Content-Security-Policy',`default-src 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; script-src 'self'${lab?" 'wasm-unsafe-eval'":''}; style-src 'self'; img-src 'self' blob:; font-src 'self'; connect-src 'self'; media-src 'self' blob:; worker-src 'none'; form-action 'none'`);
  res.setHeader('Permissions-Policy',`camera=(${lab?'self':''}), microphone=(), geolocation=()`);
  try{const body=await readFile(path);res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream','X-Content-Type-Options':'nosniff'}).end(body);}
  catch{res.writeHead(404).end();}
}).listen(port,'127.0.0.1',()=>console.log('Serving local static build on port '+port));
