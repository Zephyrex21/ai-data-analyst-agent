// Offline browser smoke test, actual DuckDB-WASM; no shared API usage.
const {chromium}=require("playwright"),assert=require("node:assert/strict"),path=require("node:path"),fs=require("node:fs");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
 const page=await browser.newPage({viewport:{width:1366,height:900},acceptDownloads:true});
 let api=0;
 try{
  await page.context().route("https://cdn.jsdelivr.net/**",r=>{
   const name=path.basename(r.request().url());return name.startsWith("duckdb-")?r.fulfill({path:path.join(process.cwd(),"node_modules/@duckdb/duckdb-wasm/dist",name),headers:{"Access-Control-Allow-Origin":"*"}}):r.abort();
  });
  await page.route("**/api/**",r=>{api++;return r.abort();});
  const base=process.env.EVAL_BASE_URL||"http://localhost:4173";
  await page.goto(base);
  await page.getByRole("button",{name:"Analytical memory",exact:true}).click();
  await page.getByRole("button",{name:"Try with example data"}).click();
  await page.locator(".analysis-turn .result-metric strong").waitFor({timeout:45000});
  assert.equal(await page.getByText("Result provenance",{exact:true}).count(),0);
  assert.equal(await page.getByText(/Execution timeline/).count(),0);
  assert.equal(await page.locator(".analysis-turn table").count(),0);
  await page.getByRole("button",{name:"Turn on Dev Mode"}).click();
  await page.getByText("Numerically cross-checked",{exact:true}).waitFor({timeout:45000});
  assert.equal(await page.locator(".analysis-turn").last().locator(".result-metric strong").last().getAttribute("title"),"180");
  await page.getByRole("button",{name:"Same but average",exact:true}).click({timeout:15000});
  await page.getByText(/Context from/).waitFor();
  await page.locator(".analysis-turn").last().getByText("Numerically cross-checked",{exact:true}).waitFor();
  assert.equal(await page.locator(".analysis-turn").last().locator(".result-metric strong").last().getAttribute("title"),"90");
  await page.locator(".analysis-turn").last().getByText("Result provenance",{exact:true}).click();
  const download=page.waitForEvent("download");
  await page.getByRole("button",{name:"Export evidence JSON"}).click();
  const result=JSON.parse(fs.readFileSync(await (await download).path(),"utf8"));
  assert.equal(result.verification.status,"verified");assert.equal(result.result.preview[0].avg,90);assert.equal(result.memory.sourceTurnId,1);assert.match(result.dataset.sha256,/^[a-f0-9]{64}$/);
  await page.goto(base);
  await page.getByRole("button",{name:"Open workspace",exact:true}).click();
  await page.waitForURL("**/app");
  await page.locator(".upload-welcome").waitFor();
  await page.locator('.upload-welcome input[type=file]').setInputFiles({name:"measurements.csv",mimeType:"text/csv",buffer:Buffer.from("measurement\n12\n14\n15\n16\n17\n18\n19\n20\n72")});
  await page.getByText("First-pass discoveries").waitFor();
  await page.getByText("measurement has unusual observations").waitFor();
  await page.goto(base);
  await page.getByRole("button",{name:"Multi-dataset analysis",exact:true}).click();
  await page.getByRole("button",{name:"Try with example data"}).click();
  await page.getByRole("button",{name:/region → region · 4\/4 matches/}).click();
  await page.getByRole("button",{name:"Run verified analysis"}).click();
  await page.getByText("Alpine",{exact:true}).first().waitFor({timeout:45000});
  assert.equal(api,0);
  console.log("PASS: homepage launch, verified contextual recalculation 180 → 90, SHA-256 evidence download, proactive anomaly screening and relational demo; zero API calls.");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
