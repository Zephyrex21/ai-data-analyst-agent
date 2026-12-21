// Offline execution benchmark. No credentials, network or model-generated SQL.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const duckdb = require("@duckdb/duckdb-wasm/blocking");
const Papa = require("papaparse");

async function benchmark() {
  const db = await duckdb.createDuckDB({
    mvp: { mainModule: require.resolve("@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm") },
  }, new duckdb.VoidLogger(), duckdb.NODE_RUNTIME);
  await db.instantiate();
  const csv = fs.readFileSync("public/sample-sales-data.csv", "utf8");
  db.registerFileText("sales.csv", csv);
  const conn = db.connect();
  try {
    conn.query("CREATE TABLE data AS SELECT * FROM read_csv_auto('sales.csv', header=true, sample_size=-1)");
    const {data, errors} = Papa.parse(csv, {header:true, skipEmptyLines:true});
    assert.deepEqual(errors, []);
    assert.equal(data.length, 1440);
    const regions = [null, "North", "South", "East", "West"];
    const products = [null, "Widget A", "Widget B", "Widget C", "Widget D"];
    let checks = 0;
    for (const region of regions) for (const product of products) {
      const rows = data.filter(r => (!region || region === r.region) && (!product || product === r.product));
      assert.ok(rows.length > 0);
      const cents = rows.map(r => Math.round(Number(r.revenue) * 100));
      const expected = [
        rows.length, rows.reduce((n,r) => n + Number(r.units_sold), 0),
        cents.reduce((a,b) => a + b, 0), Math.min(...cents), Math.max(...cents),
        new Set(rows.map(r => r.date)).size,
      ];
      const filters = [region && `region = '${region}'`, product && `product = '${product}'`].filter(Boolean);
      const sql = `SELECT count(*), sum(units_sold), round(sum(revenue)*100),
        round(min(revenue)*100), round(max(revenue)*100), count(distinct date)
        FROM data ${filters.length ? "WHERE " + filters.join(" AND ") : ""}`;
      const result = conn.query(sql);
      expected.forEach((value, i) => {
        assert.equal(Number(result.getChildAt(i).get(0)), value, `${region} / ${product}, metric ${i}`);
        checks++;
      });
    }
    console.log(`${checks} numerical checks passed across 25 SQL slices. Model accuracy was not measured.`);
  } finally { conn.close(); }
}
benchmark().catch(error => { console.error(error); process.exitCode = 1; });
