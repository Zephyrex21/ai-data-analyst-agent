// Explicit opt-in only. Sends synthetic data to the configured application.
const { chromium } = require("playwright");
const XLSX = require("xlsx");
const assert = require("node:assert/strict");
const book = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
  ["route","minutes","trips"],["Blue",18,2],["Red",30,1],["Green",12,4],["Blue",20,3]
]),"Trips");

const fixtures = [
  ["scores.csv",Buffer.from("classroom,student,points\nA,Asha,70\nB,Jay,60\nA,Dev,90\nB,Nia,50"),[
    ["Hello!", /scores.csv/i],
    ["What columns are in my file?", /classroom.*student.*points/is],
    ["What is the total of points?",270],
    ["And just for classroom A?",160],
    ["Show average points by classroom.", {A:80,B:55}],
    ["Thanks!",/anytime|happy to help|sure thing/i],
  ]],
  ["stock.json",Buffer.from(JSON.stringify([
    {store:"East",points:4,units:5,price:12},{store:"West",points:7,units:3,price:20},{store:"East",points:1,units:2,price:3}
  ])),[
    ["What is the total of points?",12],
    ["What is the total inventory value, units times price summed across rows?",126],
    ["Which student got the highest exam score?",/only answer|answerable|unavailable/i],
  ]],
  ["trips.xlsx",XLSX.write(book,{type:"buffer",bookType:"xlsx"}),[
    ["What can you do?", /counts, sums, averages/i],
    ["What is the average of minutes?",20],
    ["How many trips were there for Blue?",5],
    ["Tell me a joke.",/only answer|answerable/i],
  ]],
];
function matrix() {
  const rows = ["team,week,points,units"];
  const cases = [];
  for (let i=1;i<=25;i++) {
    const team = "Team" + i;
    rows.push(`${team},1,${i},2`,`${team},2,${i+4},5`);
    cases.push([`For team ${team}, what is the sum of points?`, 2*i+4],
      [`What is the mean of points for team ${team}?`,i+2],
      [`Maximum points for team ${team}?`,i+4],
      [`Sum of points times units for team ${team}?`,7*i+20]);
  }
  return ["teams.csv",Buffer.from(rows.join("\n")),cases];
}

async function check(turn, expected) {
  if (expected instanceof RegExp) {
    assert.match(await turn.locator(".analysis-narrative").innerText({timeout:2500}), expected);
  } else if (typeof expected === "number") {
    const value = await turn.locator(".result-metric strong").getAttribute("title",{timeout:2500});
    assert.ok(value && Math.abs(Number(value)-expected)<1e-6, `expected ${expected}, received ${value}`);
  } else {
    const table = turn.getByRole("button",{name:"Table",exact:true});
    if (await table.count()) await table.click();
    const rows = await turn.locator("tbody tr").evaluateAll(items => items.map(row =>
      [...row.querySelectorAll("td[title]")].map(cell => cell.title)));
    assert.equal(rows.length,Object.keys(expected).length);
    for (const [key,n] of Object.entries(expected)) {
      assert.ok(rows.some(row => row.includes(key) && row.some(x => Number(x) === n)),key);
    }
  }
}

async function main() {
  const limit = Number(process.env.EVAL_LIMIT ?? 0);
  assert.ok(Number.isInteger(limit) && limit > 0 && limit <= 113,"Set EVAL_LIMIT=1..113 to opt into live requests. Retries and summaries may add requests.");
  const base = new URL(process.env.EVAL_BASE_URL || "http://localhost:3000");
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN || undefined});
  let attempted=0, passed=0;
  try {
    const page = await browser.newPage({viewport:{width:1280,height:900}});
    page.on("dialog", d=>d.accept());
    await page.goto(new URL("/app",base).href);
    for (const [name,buffer,questions] of [...fixtures,matrix()]) {
      if (attempted >= limit) break;
      if (attempted) await page.getByLabel("Replace dataset").click();
      await page.locator("input[type=file]").setInputFiles({name,buffer,mimeType:"application/octet-stream"});
      await page.getByText("Ready",{exact:true}).waitFor();
      assert.equal(await page.locator(".analysis-turn").count(),0,"Previous file still visible");
      for (const [question,expected] of questions) {
        if (attempted >= limit) break;
        const next = await page.locator(".analysis-turn").count();
        await page.getByLabel("Ask a question about your data").fill(question);
        await page.getByLabel("Send question").click();
        attempted++;
        const turn = page.locator(".analysis-turn").nth(next);
        await turn.locator(".analysis-complete,.analysis-error").first().waitFor({timeout:100000});
        try {
          await check(turn,expected);
          passed++;
          console.log("PASS",name,question);
        } catch(error) {
          console.error("FAIL",name,question,error.message,(await turn.innerText()).slice(0,350));
        }
        await new Promise(resolve=>setTimeout(resolve,6500));
      }
    }
  } finally {
    await browser.close();
    console.log(`${passed}/${attempted} live workspace checks passed`);
    if (passed !== attempted || attempted !== limit) process.exitCode=1;
  }
}
main().catch(err=>{console.error(err);process.exitCode=1;});
