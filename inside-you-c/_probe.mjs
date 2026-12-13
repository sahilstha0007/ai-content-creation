import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import puppeteer from 'puppeteer-core';
const ROOT=path.resolve('.');
const server=http.createServer((req,res)=>{const p=decodeURIComponent(new URL(req.url,'http://l').pathname);const f=path.join(ROOT,p==='/'?'index.html':p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end();}res.writeHead(200,{'Content-Type':path.extname(f)==='.html'?'text/html':'text/javascript'});fs.createReadStream(f).pipe(res);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage(); await page.setViewport({width:1080,height:1920});
await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
await page.waitForFunction('window.REEL&&window.REEL.ready');
const frames=process.argv[2].split(',').map(Number);
for (const f of frames) {
  const r = await page.evaluate(i=>{
    window.REEL.renderFrame(i);
    const cam=window.__cam; const d=window.__dbg;
    cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const pr=(o)=>{ if(!o.visible) return null; const p=o.position.clone(); p.project(cam);
      return {x:Math.round((p.x*0.5+0.5)*1080), y:Math.round((-p.y*0.5+0.5)*1920), z:+p.z.toFixed(2)}; };
    const np=pr(d.CAP), ne=pr(d.NEU), sp=pr(d.SPK), ge=pr(d.GERM);
    return {f:i, cap:np, neu:ne, spk:sp, ger:ge,
      camPos:cam.position.toArray().map(v=>+v.toFixed(2)), camFov:cam.fov};
  }, f);
  console.log(JSON.stringify(r));
}
await browser.close(); server.close(); process.exit(0);
