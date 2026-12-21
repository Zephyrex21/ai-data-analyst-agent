// Offline responsive/accessibility smoke test; real DuckDB-WASM, no provider quota.
const {chromium}=require("playwright"),assert=require("node:assert/strict"),path=require("node:path");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try {
  for(const width of [390,768,1440]){
   const page=await browser.newPage({viewport:{width,height:900},reducedMotion:"reduce"});
   let api=0;
   await page.context().route("https://cdn.jsdelivr.net/**",r=>{const name=path.basename(r.request().url());return name.startsWith("duckdb-")?r.fulfill({path:path.join(process.cwd(),"node_modules/@duckdb/duckdb-wasm/dist",name),headers:{"Access-Control-Allow-Origin":"*"}}):r.abort();});
   await page.route("**/api/**",r=>{api++;return r.abort();});
   await page.goto(process.env.EVAL_BASE_URL||"http://localhost:4173");
   await page.getByRole("heading",{name:"Ask your data. See the proof."}).waitFor();
   const assertWidth=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"document horizontal overflow at "+width);
   await assertWidth();
   await page.getByText("Analytical memory",{exact:true}).click();
   await page.getByRole("button",{name:"Try with example data"}).click();
   await page.locator(".analysis-turn .result-metric strong").waitFor({timeout:45000});
   assert.equal(await page.locator(".analysis-turn .result-metric strong").getAttribute("title"),"180");
   await assertWidth();
   assert.equal(await page.locator(".analysis-turn summary").count(),0);
   await page.getByRole("button",{name:"Turn on Dev Mode"}).click();
   await page.getByText("Result provenance",{exact:true}).waitFor();
   await assertWidth();
   await page.getByRole("button",{name:"Turn off Dev Mode"}).click();
   assert.equal(await page.locator(".analysis-turn summary").count(),0);
   assert.equal(api,0);
   console.log("PASS: "+width+"px, reduced motion, no document overflow, normal/Dev Mode switch, verified local answer");
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
