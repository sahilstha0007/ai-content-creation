import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
const ROOT = path.resolve('.');
const MIME={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript'};
const server=http.createServer((req,res)=>{const p=decodeURIComponent(new URL(req.url,'http://l').pathname);const f=path.join(ROOT,p==='/'?'index.html':p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end();}res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const port=server.address().port;
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage();
await page.setViewport({width:1080,height:1920,deviceScaleFactor:1});
const t0=Date.now();
await page.goto(`http://127.0.0.1:${port}/index.html`);
await page.waitForFunction('window.REEL&&window.REEL.ready');
console.log('startup ms',Date.now()-t0);
const frames=[12,100,250,420,560,700,900,1000,1150,1300,1450,1600,1750,1900,2050];
for(const f of frames){
  const a=Date.now();
  await page.evaluate(i=>window.REEL.renderFrame(i),f);
  console.log(f, Date.now()-a);
}
await browser.close();server.close();process.exit(0);
