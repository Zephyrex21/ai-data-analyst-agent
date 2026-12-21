"""Independent gold oracle: Python CSV/statistics, no application code or SQL.
Generate once and commit the answer sheet; rerun to reproduce the same values."""
import csv, json, statistics
from pathlib import Path
root=Path(__file__).resolve().parents[1]
rows=list(csv.DictReader((root/"sample-data/wine-chemistry.csv").open()))
values=lambda key, subset=rows:[float(r[key]) for r in subset]
mg=values("magnesium"); ci=values("color_intensity"); ac=values("malic_acid"); pr=values("proline")
mean=statistics.mean
groups={c:[r for r in rows if r["cultivar"]==c] for c in sorted({r["cultivar"] for r in rows})}
def one(x):return [[x]]
def case(id,q,expected,category):return dict(id=id,question=q,expected=expected,category=category,dataset="wine")
cases=[
 case("rows","How many rows?",one(len(rows)),"exact"),
 case("ph-mean","Average malic_acid",one(mean(ac)),"exact"),
 case("max-proline","Maximum proline",one(max(pr)),"exact"),
 case("min-magnesium","Minimum magnesium",one(min(mg)),"exact"),
 case("class-count","Count distinct cultivar",one(len(groups)),"exact"),
 case("threshold-fixed","Count rows where magnesium > 110",one(sum(v>110 for v in mg)),"exact"),
 case("class-restricted","Average magnesium where cultivar = 'class_2'",one(mean(values("magnesium",groups["class_2"]))),"exact"),
 case("grouped","Average proline by cultivar, highest to lowest",sorted([[k,mean(values("proline",v))] for k,v in groups.items()],key=lambda r:(-r[1],r[0])),"exact"),
 case("normalized-acid","Average malic acid",one(mean(ac)),"semantic"),
 case("normalized-color","Maximum color intensity",one(max(ci)),"semantic"),
 case("normalized-phenols","Average total phenols",one(mean(values("total_phenols"))),"semantic"),
 case("normalized-ash","Minimum alcalinity of ash",one(min(values("alcalinity_of_ash"))),"semantic"),
 case("normalized-filter","Count rows where color intensity > 5",one(sum(v>5 for v in ci)),"semantic"),
 case("norm-group","Average malic acid by cultivar, highest to lowest",sorted([[k,mean(values("malic_acid",v))] for k,v in groups.items()],key=lambda r:(-r[1],r[0])),"semantic"),
 case("above-mean","How many rows have magnesium above its average?",one(sum(v>mean(mg) for v in mg)),"graph"),
 case("below-mean","What percentage of rows have color intensity below its average?",one(sum(v<mean(ci) for v in ci)/len(rows)*100),"graph"),
 case("range","difference(maximum malic acid, minimum malic acid)",one(max(ac)-min(ac)),"graph"),
 case("ratio","ratio(average magnesium, average proline)",one(mean(mg)/mean(pr)),"graph"),
 case("percent-change","percent_change(average proline where cultivar = 'class_1', average proline where cultivar = 'class_2')",one((mean(values("proline",groups["class_1"]))-mean(values("proline",groups["class_2"])))/abs(mean(values("proline",groups["class_2"])))*100),"graph"),
 case("nested","share(count_above(magnesium, average magnesium), count rows)",one(sum(v>mean(mg) for v in mg)/len(rows)*100),"graph"),
 case("reused","ratio(average malic acid, average malic_acid)",one(1),"graph"),
 case("dependent-nested","difference(count_above(magnesium, average magnesium), count_below(magnesium, average magnesium))",one(sum(v>mean(mg) for v in mg)-sum(v<mean(mg) for v in mg)),"graph"),
]
for id,q in [("gross-net","Total revenue"),("units-ambiguous","Total quantity"),("nested-ambiguous","ratio(total revenue,count rows)"),("unit-confirmation","Average temperature")]:
 cases.append(dict(id=id,question=q,expected="clarify",category="ambiguity",dataset="synthetic"))
(root/"eval/ablation-gold.json").write_text(json.dumps(cases,indent=2)+"\n")
