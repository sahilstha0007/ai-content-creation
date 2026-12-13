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
await page.goto(`http://127.0.0.1:${port}/index.html`);
await page.waitForFunction('window.REEL&&window.REEL.ready');
await page.evaluate(()=>window.REEL.renderFrame(1050));
console.log(JSON.stringify(await page.evaluate(()=>{
  const c=document.querySelector('canvas'); const r=c.getBoundingClientRect();
  const cs=getComputedStyle(c);
  const caps=[...document.querySelectorAll('div')];
  return {canvas:{w:c.width,h:c.height,cssW:r.width,cssH:r.height,style:cs.width+'x'+cs.height},
    cap:caps[0].getBoundingClientRect().toJSON(), capText:caps[0].textContent,
    body:getComputedStyle(document.body).width+'x'+getComputedStyle(document.body).height,
    scroll:[document.documentElement.scrollWidth,document.documentElement.scrollHeight]};
})));
await browser.close();server.close();process.exit(0);
