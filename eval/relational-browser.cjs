// Actual browser + DuckDB-WASM and two independent file uploads; external API disabled.
const {chromium}=require("playwright"),assert=require("node:assert/strict"),path=require("node:path");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
 const page=await browser.newPage({viewport:{width:1366,height:900}});
 const apiCalls=[];
 try{
  await page.context().route("https://cdn.jsdelivr.net/**",r=>{
    const name=path.basename(r.request().url());
    return name.startsWith("duckdb-")?r.fulfill({path:path.join(process.cwd(),"node_modules/@duckdb/duckdb-wasm/dist",name),headers:{"Access-Control-Allow-Origin":"*"}}):r.abort();
  });
  await page.route("**/api/**",r=>{apiCalls.push(r.request().url());return r.abort();});
  await page.goto(new URL("/app",process.env.EVAL_BASE_URL||"http://localhost:4173").href);
  await page.locator('input[type=file]').setInputFiles({name:"orders.csv",mimeType:"text/csv",buffer:Buffer.from("customer_id,revenue\n001,120\n002,80\n001,40\n003,60")});
  await page.getByText("Ready",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Turn on Dev Mode"}).click();
  await page.getByLabel("Ask a question about your data").fill("Total revenue");
  await page.getByLabel("Send question").click();
  await page.getByText("Numerically cross-checked",{exact:true}).waitFor();
  assert.equal(Number(await page.locator(".analysis-turn .result-metric strong").getAttribute("title")),300);
  await page.getByRole("button",{name:"Analysis Lab"}).click();
  await page.getByLabel("Add datasets").setInputFiles({name:"customers.csv",mimeType:"text/csv",buffer:Buffer.from("id,segment\n001,Enterprise\n002,Retail")});
  await page.getByText("customers.csv",{exact:true}).first().waitFor();
  await page.getByLabel("Lookup dataset").selectOption("1");
  await page.getByRole("button",{name:/customer_id → id/}).click();
  await page.getByLabel("Analytical question").fill("Share of total revenue where lookup_segment = 'Enterprise' versus total revenue");
  await page.getByRole("button",{name:"Run verified analysis"}).click();
  await page.getByText(/Percentage = 53.333333%/).waitFor({timeout:45000});
  assert.equal(apiCalls.length,0);
  await page.getByRole("button",{name:"Analysis",exact:true}).click();
  await page.getByRole("button",{name:"Analysis Lab"}).click();
  await page.getByText(/Percentage = 53.333333%/).waitFor();
  console.log("PASS: actual DuckDB-WASM cross-file LEFT JOIN, two independently verified steps, final percentage, persistent datasets, zero API calls");
  if(process.env.EVAL_SCREENSHOT)await page.screenshot({path:process.env.EVAL_SCREENSHOT,fullPage:false});
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
