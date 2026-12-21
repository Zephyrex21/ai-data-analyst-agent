// Fixed, synthetic, public fixtures. Gold answers are independently specified,
// not generated using the compiler or verification implementation.
const fixture=(name,columns,rows)=>({fileName:name,columns:columns.map(([name,type])=>({name,type})),rows:rows.map(r=>Object.fromEntries(columns.map(([c],i)=>[c,r[i]]))),totalRows:rows.length,warnings:[]});
export const fixtures={
  sales:fixture("sales.csv",[["region","string"],["product","string"],["revenue","number"],["units","number"]],[
    ["North","A","120.50","2"],["South","B","80","1"],["North","B","99.50","3"],["East","A","40","1"],["South","A","60","2"],["East","B","","1"]]),
  school:fixture("school.csv",[["classroom","string"],["student","string"],["score","number"]],[
    ["A","Ada","70"],["B","Ben","60"],["A","Cia","90"],["B","Dev","50"],["B","Eli",""],["A","Ada","80"]]),
  stock:fixture("inventory.csv",[["warehouse","string"],["item","string"],["quantity","number"],["price","number"]],[
    ["East","Pen","4","2.5"],["West","Book","7","5"],["East","Book","1","5"],["West","Pen","3","2.5"],["North","Pen","0","2.5"]]),
};
const plan=(operation,column,groupBy=[],filters=[],sort="desc",limit=5000)=>({version:1,operation,...(column?{column}:{}),groupBy,filters,sort,limit});
const f=(column,op,value)=>({column,op,...(value!==undefined?{value}:{})});
export const cases=[
 {id:"sales-total",fixture:"sales",question:"What is the total revenue?",plan:plan("sum","revenue"),gold:[[400]]},
 {id:"school-avg",fixture:"school",question:"What is the average score, ignoring missing scores?",plan:plan("avg","score"),gold:[[70]]},
 {id:"stock-top",fixture:"stock",question:"Which warehouse has the highest total quantity? Return only the top warehouse and its quantity.",plan:plan("sum","quantity",["warehouse"],[],"desc",1),gold:[["West",10]]},
 {id:"sales-filter",fixture:"sales",question:"What is the sum of revenue for product A in North?",plan:plan("sum","revenue",[],[f("product","eq","A"),f("region","eq","North")]),gold:[[120.5]]},
 {id:"school-count",fixture:"school",question:"How many rows are there in the dataset?",plan:plan("count_rows"),gold:[[6]]},
 {id:"stock-threshold",fixture:"stock",question:"How many inventory records have quantity greater than 3?",plan:plan("count_rows",undefined,[],[f("quantity","gt",3)]),gold:[[2]]},
 {id:"sales-group",fixture:"sales",question:"Total revenue by region, highest to lowest.",plan:plan("sum","revenue",["region"]),gold:[["North",220],["South",140],["East",40]]},
 {id:"school-distinct",fixture:"school",question:"How many distinct students are there?",plan:plan("count_distinct","student"),gold:[[5]]},
 {id:"stock-min",fixture:"stock",question:"What is the minimum quantity?",plan:plan("min","quantity"),gold:[[0]]},
 {id:"sales-null",fixture:"sales",question:"Count the records where revenue is missing.",plan:plan("count_rows",undefined,[],[f("revenue","is_null")]),gold:[[1]]},
 {id:"school-nonnull",fixture:"school",question:"How many non-missing scores are there by classroom, lowest count first?",plan:plan("count","score",["classroom"],[],"asc"),gold:[["B",2],["A",3]]},
 {id:"stock-empty",fixture:"stock",question:"What is the sum of quantity in the South warehouse? Return null if no records match.",plan:plan("sum","quantity",[],[f("warehouse","eq","South")]),gold:[[null]]},
 {id:"sales-max",fixture:"sales",question:"What is the maximum revenue?",plan:plan("max","revenue"),gold:[[120.5]]},
 {id:"school-two-groups",fixture:"school",question:"Total score grouped by classroom and student, highest first, breaking ties by classroom and student alphabetically.",plan:plan("sum","score",["classroom","student"]),gold:[["A","Ada",150],["A","Cia",90],["B","Ben",60],["B","Dev",50],["B","Eli",null]]},
 {id:"stock-neq",fixture:"stock",question:"Count inventory rows not in warehouse East.",plan:plan("count_rows",undefined,[],[f("warehouse","ne","East")]),gold:[[3]]},
];
