"""Independent reference for fixed real-data and synthetic release cases.
No app code imported; use Decimal arithmetic and Python csv."""
import csv, json, statistics
from decimal import Decimal
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
def read(path):
    with (ROOT/path).open(newline="") as f:
        return list(csv.DictReader(f))
wine=read("sample-data/wine-chemistry.csv")
sales=read("public/sample-sales-data.csv")
customers=[
    {"customer_id":"001","segment":"Enterprise"},
    {"customer_id":"002","segment":"Retail"},
    {"customer_id":"003","segment":"Enterprise"},
]
orders=[
    {"customer_id":"001","revenue":"120"},
    {"customer_id":"002","revenue":"80"},
    {"customer_id":"001","revenue":"40"},
    {"customer_id":"003","revenue":"60"},
    {"customer_id":"004","revenue":"20"},
]
def avg(rows, col): return float(statistics.mean(Decimal(r[col]) for r in rows))
def total(rows,col): return float(sum(Decimal(r[col]) for r in rows))
def grouped(rows, key, metric, op): return sorted([[k,op([r for r in rows if r[key]==k],metric)] for k in {r[key] for r in rows}],key=lambda r:(-r[1],r[0]))
cases=[
 ("wine","How many rows?",[[len(wine)]]),
 ("wine","Average magnesium",[[avg(wine,"magnesium")]]),
 ("wine","Maximum proline",[[float(max(Decimal(r["proline"]) for r in wine))]]),
 ("wine","Minimum malic_acid",[[float(min(Decimal(r["malic_acid"]) for r in wine))]]),
 ("wine","Average flavanoids by cultivar, highest to lowest",grouped(wine,"cultivar","flavanoids",avg)),
 ("wine","Count rows where magnesium > 120",[[sum(Decimal(r["magnesium"])>120 for r in wine)]]),
 ("wine","Average alcohol where cultivar = 'class_2'",[[avg([r for r in wine if r["cultivar"]=="class_2"],"alcohol")]]),
 ("wine","Count distinct cultivar",[[len({r["cultivar"] for r in wine})]]),
 ("sales","Total revenue",[[total(sales,"revenue")]]),
 ("sales","Total units_sold by product, highest to lowest",grouped(sales,"product","units_sold",total)),
 ("sales","Average revenue by region, highest to lowest",grouped(sales,"region","revenue",avg)),
 ("sales","Total revenue where region = 'East'",[[total([r for r in sales if r["region"]=="East"],"revenue")]]),
 ("sales","Count rows where revenue > 1000",[[sum(Decimal(r["revenue"])>1000 for r in sales)]]),
 ("sales","Count distinct product",[[len({r["product"] for r in sales})]]),
]
lookup={r["customer_id"]:r["segment"] for r in customers}
enterprise=total([r for r in orders if lookup.get(r["customer_id"])=="Enterprise"],"revenue")
# Construct a controlled monthly linear trend; analytical oracle is the given function.
series=[{"date":f"2025-{m:02d}-01","revenue":str(100+20*(m-1))} for m in range(1,11)]
gold={"cases":[{"dataset":d,"question":q,"expected":v} for d,q,v in cases],"customers":customers,"orders":orders,"customerShare":100*enterprise/total(orders,"revenue"),"series":series,"forecast":[300,320,340],"trendMAE":0,"naiveMAE":30}
print(json.dumps(gold,indent=2))
