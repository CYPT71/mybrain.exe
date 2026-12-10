/**
 * Run against a Benchpress build containing the sample article, its tag and Contact.
 * PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs node .github/scripts/quality/verify-site-browser.mjs /path/to/_site
 * Optional: CHROMIUM_EXECUTABLE, SITE_BASE_PATH (defaults to /mybrain.exe).
 * Uses SwiftShader; Safari and physical GPU checks remain manual.
 */
import assert from "node:assert/strict";
import { openThemeBrowser } from "./theme-browser.mjs";
const harness = await openThemeBrowser();
const { browser, prefix, origin } = harness;
try {
 const page = await browser.newPage({viewport:{width:1440,height:1000}});
 const errors=[];
 page.on('pageerror', e=>errors.push(e.message));
 page.on('console', m=> {if (/uniform|too many active WebGL|page curl is unavailable/i.test(m.text())) errors.push(m.text());});
 await page.addInitScript(() => {
  window.curlContexts={created:0,released:0};
  const original=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(...args) {
   const gl=original.apply(this,args);
   if(gl && this.classList.contains('reader-page-curl-webgl') && !this.dataset.counted) {
    this.dataset.counted='true'; window.curlContexts.created++;
    const getExtension=gl.getExtension.bind(gl);
    gl.getExtension=(name)=>{
     const extension=getExtension(name);
     if(name==='WEBGL_lose_context' && extension) return {loseContext(){window.curlContexts.released++;extension.loseContext();}};
     return extension;
    };
   }
   return gl;
  };
 });
 await page.goto(origin+'/ressources/');
 await page.waitForFunction(()=>window.siteNavigate);
 assert.equal(await page.locator('#main-navigation [aria-current="page"]').innerText(),'Journal');
 await page.locator('.article-filter-chip').last().click();
 await page.waitForURL('**/t/informatique/');
 assert.equal(await page.locator('#main-navigation [aria-current="page"]').innerText(),'Journal');
 await page.locator('.article-filter-chip--all').click();
 await page.waitForURL('**/ressources/');
 await page.locator('.book-spine-link').first().hover();
 await page.locator('#main-navigation a').last().focus();
 await page.keyboard.press('Enter');
 await page.waitForURL('**/contact/');
 assert.equal(await page.locator('#main-navigation [aria-current="page"]').innerText(),'Contact');
 await page.goBack();
 await page.waitForURL('**/ressources/');
 await page.waitForTimeout(1000);
 await page.waitForFunction(()=>document.querySelector('#main-navigation [aria-current="page"]')?.textContent.trim()==='Journal');
 const articleURL=await page.locator('.book-spine-link').first().getAttribute('href');
 await page.goto(new URL(articleURL,origin).href);
 await page.waitForSelector('.reader-spread.is-active');
 await page.waitForTimeout(1000);
 const state=await page.evaluate(()=>({spreads:document.querySelectorAll('.reader-spread').length,root:document.querySelector('.article-page').dataset.journalRoot}));
 assert.ok(state.spreads>1);
 assert.equal(state.root,prefix+'/ressources/');
 console.log('PASS navbar, tags, keyboard, history, base path; checking repeated turns.');
 for(let i=0;i<20;i++) {
  await page.locator(i%2===0?'[data-reader-next]':'[data-reader-previous]').click();
  await page.waitForTimeout(1100);
  assert.equal(await page.locator('.reader-turn-leaf').count(),0);
  if(i%5===4) console.log(`Checked ${i+1} turns.`);
 }
 assert.deepEqual(await page.evaluate(()=>window.curlContexts), {created:20,released:20});
 await page.locator('[data-reader-next]').click();
 await page.evaluate(()=>window.activateMyBrainShaders(false));
 assert.equal(await page.locator('.reader-page-curl-webgl').count(),0);
 await page.waitForTimeout(1100);
 await page.locator('[data-reader-previous]').click();
 await page.waitForTimeout(1100);
 assert.deepEqual(await page.evaluate(()=>window.curlContexts),{created:21,released:21});
 await page.evaluate(()=>window.activateMyBrainShaders(true));
 await page.locator('[data-reader-next]').click();
 await page.evaluate(()=>window.dispatchEvent(new Event('resize')));
 await page.waitForTimeout(400);
 assert.equal(await page.locator('.reader-turn-leaf').count(),0);
 assert.deepEqual(await page.evaluate(()=>window.curlContexts),{created:22,released:22});
 await page.locator('[data-reader-next]').click();
 await page.evaluate(url=>window.siteNavigate(url),origin+'/ressources/');
 await page.waitForURL('**/ressources/');
 assert.deepEqual(await page.evaluate(()=>window.curlContexts),{created:23,released:23});
 assert.equal(await page.locator('.external-link canvas').count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS generated site: navbar, tags, history, base path, 20 turns, OFF, resize/navigation cancellation; 23 contexts released.');
 const fallback=await browser.newPage();
 await fallback.route('**/reader-page-curl.*.glsl',route=>route.abort());
 await fallback.route('**/paper-ball-webgl.js',route=>route.abort());
 await fallback.goto(new URL(articleURL,origin).href);
 await fallback.waitForSelector('.reader-spread.is-active');
 await fallback.waitForTimeout(600);
 await fallback.locator('[data-reader-next]').click();
 await fallback.waitForTimeout(1100);
 assert.equal(await fallback.locator('.reader-turn-leaf').count(),0);
 await fallback.locator('[data-reader-expand]').click();
 await fallback.waitForSelector('.article-page.is-reader-expanded');
 await fallback.waitForTimeout(600);
 await fallback.locator('[data-reader-close]').click();
 await fallback.waitForURL('**/ressources/');
 console.log('PASS missing GLSL and optional paper module: pagination, CSS turn, close link.');
 await page.setViewportSize({width:390,height:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
 console.log('PASS mobile navbar: no horizontal overflow.');
} finally { await harness.close(); }
