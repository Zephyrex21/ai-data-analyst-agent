const {chromium}=require("playwright"),assert=require("node:assert/strict"),path=require("node:path");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
 const page=await browser.newPage({viewport:{width:1366,height:900}});
 try{
  await page.context().route("https://cdn.jsdelivr.net/**",r=>{
    const name=path.basename(r.request().url());return name.startsWith("duckdb-")?r.fulfill({path:path.join(process.cwd(),"node_modules/@duckdb/duckdb-wasm/dist",name),headers:{"Access-Control-Allow-Origin":"*"}}):r.abort();
  });
  await page.route("**/api/**",r=>{throw Error("Unexpected API request "+r.request().url());});
  await page.goto(new URL("/app",process.env.EVAL_BASE_URL||"http://localhost:4173").href);
  await page.locator('input[type=file]').setInputFiles(path.resolve("public/sample-sales-data.csv"));
  await page.getByText("Ready",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Analysis Lab"}).click();
  await page.getByLabel("Add datasets").setInputFiles(path.resolve("public/region-teams.csv"));
  await page.getByText("region-teams.csv",{exact:true}).first().waitFor();
  await page.getByLabel("Lookup dataset").selectOption("1");
  await page.getByRole("button",{name:/region → region.*1440\/1440/}).click();
  await page.getByLabel("Analytical question").fill("Share of total revenue where lookup_team = 'Alpine' versus total revenue");
  await page.getByRole("button",{name:"Run verified analysis"}).click();
  await page.getByText(/Percentage = 30.73129%/).waitFor({timeout:45000});
  const value=Number(await page.locator(".studio .result-metric strong").first().getAttribute("title"));
  assert.ok(Math.abs(value-30.73129010300654)<1e-9);
  await page.getByText("Verified conclusion",{exact:true}).scrollIntoViewIfNeeded();
  if(process.env.EVAL_SCREENSHOT)await page.screenshot({path:process.env.EVAL_SCREENSHOT});
  console.log("PASS: bundled sales plus region teams; 1440 matches; Alpine share "+value+"%; independent decimal gold match.");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
