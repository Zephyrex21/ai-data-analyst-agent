// Browser + real DuckDB-WASM, no provider calls. Covers chat, clarification and graph evidence.
const {chromium}=require("playwright"),assert=require("node:assert/strict"),path=require("node:path");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
 const page=await browser.newPage({viewport:{width:1366,height:900}});
 let api=0;
 try{
  await page.context().route("https://cdn.jsdelivr.net/**",r=>{
    const name=path.basename(r.request().url());return name.startsWith("duckdb-")?r.fulfill({path:path.join(process.cwd(),"node_modules/@duckdb/duckdb-wasm/dist",name),headers:{"Access-Control-Allow-Origin":"*"}}):r.abort();
  });
  await page.route("**/api/**",r=>{api++;return r.abort();});
  await page.goto(new URL("/app",process.env.EVAL_BASE_URL||"http://localhost:4173").href);
  await page.locator('input[type=file]').setInputFiles({name:"amounts.csv",mimeType:"text/csv",buffer:Buffer.from("grossRevenue_USD,netRevenue_EUR\n10,8\n20,15\n60,40")});
  await page.getByText("Ready",{exact:true}).waitFor();
  const ask=async q=>{
   await page.getByLabel("Ask a question about your data").fill(q);
   await page.getByLabel("Send question").click();
  };
  await ask("Total revenue");
  await page.getByText(/I need to confirm what/).waitFor();
  assert.equal(await page.locator(".analysis-turn").last().locator(".result-metric").count(),0);
  await page.waitForTimeout(3200);
  await ask("What percentage of rows have gross revenue USD above its average?");
  await page.getByText(/Percentage = 33.333333%/).waitFor({timeout:45000});
  await page.getByRole("button",{name:"Turn on Dev Mode"}).click();
  await page.getByText("Verified task graph · 4 steps").waitFor();
  assert.ok(Math.abs(Number(await page.locator(".analysis-turn").last().locator(".result-metric strong").last().getAttribute("title"))-100/3)<1e-9);
  await page.getByRole("button",{name:"Analysis Lab"}).click();
  await page.getByLabel("Analytical question").fill("difference(count_above(gross revenue USD, average gross revenue USD), count_below(gross revenue USD, average gross revenue USD))");
  await page.getByRole("button",{name:"Run verified analysis"}).click();
  await page.getByText(/Difference = -1/).waitFor({timeout:45000});
  assert.equal(api,0);
  console.log("PASS: ambiguous metric clarification, normalized schema binding, four-step chat graph, nested threshold in Lab; real DuckDB-WASM, zero API calls.");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
