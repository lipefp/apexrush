// No npm dependencies: serve the original ESM CDN imports over HTTP. For local development only.
import http from 'node:http';
import {createReadStream,statSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
const root=resolve(import.meta.dirname);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.glb':'model/gltf-binary','.hdr':'application/octet-stream','.wav':'audio/wav','.mp3':'audio/mpeg','.ogg':'audio/ogg','.jpg':'image/jpeg','.svg':'image/svg+xml'};
http.createServer((req,res)=>{try{const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);const p=path==='/'?'/index.html':path;const f=resolve(root,'.'+(p.startsWith('/assets/')||p.startsWith('/ui-icons/')||p==='/boot.js'?'/public':'')+p);if(!f.startsWith(root+sep)||!statSync(f).isFile())throw Error();const n=statSync(f).size;res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream','Content-Length':n,'Cache-Control':p.startsWith('/assets/')?'public, max-age=3600':'no-cache'});if(req.method==='HEAD')res.end();else createReadStream(f).pipe(res);}catch{res.writeHead(404);res.end('Not found');}}).listen(Number(process.env.PORT || 4173),'127.0.0.1',function(){console.log('Apex Rush: http://localhost:'+this.address().port);});
