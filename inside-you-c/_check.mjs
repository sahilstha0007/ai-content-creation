import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import puppeteer from 'puppeteer-core';
const ROOT=path.resolve('.');
const server=http.createServer((req,res)=>{const p=decodeURIComponent(new URL(req.url,'http://l').pathname);const f=path.join(ROOT,p==='/'?'index.html':p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end();}res.writeHead(200,{'Content-Type':path.extname(f)==='.html'?'text/html':'text/javascript'});fs.createReadStream(f).pipe(res);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage(); await page.setViewport({width:1080,height:1920});
page.on('console',m=>console.log('[con]',m.type(),m.text().slice(0,300)));
page.on('pageerror',e=>console.log('[ERR]',e.message.slice(0,300)));
const t0=Date.now();
await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
try{await page.waitForFunction('window.REEL&&window.REEL.ready',{timeout:40000});console.log('ready in',Date.now()-t0);}catch(e){console.log('NOT READY',Date.now()-t0);}
await browser.close();server.close();process.exit(0);
