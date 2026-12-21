// Structured-plan browser test with actual DuckDB-WASM and mocked AI; no provider quota consumed.
const {chromium}=require("playwright"),assert=require("node:assert/strict"),path=require("node:path");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
 const page=await browser.newPage({viewport:{width:1280,height:850}});
 const calls=[];
 try {
  await page.context().route("https://cdn.jsdelivr.net/**",r=>{
    const name=path.basename(r.request().url());
    return name.startsWith("duckdb-")?r.fulfill({path:path.join(process.cwd(),"node_modules/@duckdb/duckdb-wasm/dist",name),headers:{"Access-Control-Allow-Origin":"*"}}):r.abort();
  });
  await page.route("**/api/**",r=>{
    const body=r.request().postDataJSON();calls.push({url:r.request().url(),body});
    const data=r.request().url().endsWith("generate-query")?{engine:"sql",plan:{version:1,operation:"sum",column:"Sales Amount",groupBy:[],filters:[],sort:"desc",limit:5000},provider:"groq"}:{summary:"Sum calculated.",provider:"groq"};
    return r.fulfill({json:data});
  });
  page.on("dialog",d=>d.accept());
  await page.goto(new URL("/app",process.env.EVAL_BASE_URL||"http://localhost:4173").href);
  async function load(name,csv) {
    await page.locator('input[type=file]').setInputFiles({name,mimeType:"text/csv",buffer:Buffer.from(csv)});
    await page.getByText("Ready",{exact:true}).waitFor();
  }
  async function ask(question,n) {
    await page.getByLabel("Ask a question about your data").fill(question);
    await page.getByLabel("Send question").click();
    const value=page.locator(".analysis-turn").last().locator(".result-metric strong");
    await value.waitFor();
    assert.equal(Number(await value.getAttribute("title")),n);
    await page.getByText("Numerically cross-checked",{exact:true}).last().waitFor();
    await page.getByText("Analytical plan",{exact:true}).last().waitFor();
  }
  await load("sales.csv","Sales Amount,private_note\n10,SECRET_ROW\n20,SECRET_ROW_2");
  await page.getByRole("button",{name:"Turn on Dev Mode"}).click();
  assert.equal(await page.getByLabel("Share sample values and results with AI").isChecked(),false);
  await ask("Please calculate the sum across the Sales Amount column.",30);
  assert.ok(!JSON.stringify(calls).includes("SECRET_ROW"));
  assert.equal(calls.length,1);
  await page.getByRole("button",{name:"Replace dataset"}).click();
  await load("new.csv","Sales Amount,private_note\n7,SECOND_SECRET\n8,SECOND_SECRET");
  await page.getByLabel("Share sample values and results with AI").check();
  await ask("Please calculate the sum across the Sales Amount column.",15);
  assert.ok(calls.some(c=>JSON.stringify(c.body).includes("SECOND_SECRET")));
  assert.ok(!JSON.stringify(calls).includes("SECRET_ROW"));
  console.log("PASS: structured plan, compiled SQL, independent verification, fresh datasets, privacy; no live provider requests");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
