// Six fixed, synthetic datasets. All expected answers are independently
// calculated from the listed values, with explicit NULL, filtering and ranking semantics.
import {fixtures as original} from "./plan-cases.mjs";
const fixture=(fileName,columns,rows)=>({fileName,columns:columns.map(([name,type])=>({name,type})),rows:rows.map(r=>Object.fromEntries(columns.map(([c],i)=>[c,String(r[i]??"")]))),totalRows:rows.length,warnings:[]});
export const datasets={
 ...original,
 hospital:fixture("hospital.csv",[["ward","string"],["patient","string"],["stay","number"],["cost","number"]],[["ICU","P1",5,1000],["General","P2",2,200],["ICU","P3",7,1400],["General","P4",1,100],["General","P5",null,150]]),
 energy:fixture("energy.csv",[["site","string"],["meter","string"],["kwh","number"],["temperature","number"]],[["A","M1",10,-2],["A","M2",20,0],["B","M3",30,4],["B","M3",null,6],["C","M4",0,8]]),
 delivery:fixture("delivery.csv",[["zone","string"],["courier","string"],["minutes","number"],["distance","number"]],[["Metro","K",30,5],["Rural","L",60,20],["Metro","M",20,3],["Rural","L",90,30],["Metro","K",null,2],["Coast","N",40,7]])
};
// One fixed independently authored answer sheet per domain. Values are not
// derived with either analytics implementation.
const details={
 sales:{group:"region",metric:"revenue",id:"product",filter:"North",threshold:80,rows:6,valid:5,distinct:2,total:400,avg:80,min:40,max:120.5,subset:220,subsetN:2,above:2,below:2,missing:1,grouped:[["North",220],["South",140],["East",40]],counts:[["East",2],["North",2],["South",2]],distinctGroups:3,nonMatch:180},
 school:{group:"classroom",metric:"score",id:"student",filter:"A",threshold:70,rows:6,valid:5,distinct:5,total:350,avg:70,min:50,max:90,subset:240,subsetN:3,above:2,below:2,missing:1,grouped:[["A",240],["B",110]],counts:[["A",3],["B",3]],distinctGroups:2,nonMatch:110},
 stock:{group:"warehouse",metric:"quantity",id:"item",filter:"West",threshold:3,rows:5,valid:5,distinct:2,total:15,avg:3,min:0,max:7,subset:10,subsetN:2,above:2,below:2,missing:0,grouped:[["West",10],["East",5],["North",0]],counts:[["East",2],["West",2],["North",1]],distinctGroups:3,nonMatch:5},
 hospital:{group:"ward",metric:"stay",id:"patient",filter:"ICU",threshold:2,rows:5,valid:4,distinct:5,total:15,avg:3.75,min:1,max:7,subset:12,subsetN:2,above:2,below:1,missing:1,grouped:[["ICU",12],["General",3]],counts:[["General",3],["ICU",2]],distinctGroups:2,nonMatch:3},
 energy:{group:"site",metric:"kwh",id:"meter",filter:"B",threshold:20,rows:5,valid:4,distinct:4,total:60,avg:15,min:0,max:30,subset:30,subsetN:2,above:1,below:2,missing:1,grouped:[["A",30],["B",30],["C",0]],counts:[["A",2],["B",2],["C",1]],distinctGroups:3,nonMatch:30},
 delivery:{group:"zone",metric:"minutes",id:"courier",filter:"Rural",threshold:40,rows:6,valid:5,distinct:4,total:240,avg:48,min:20,max:90,subset:150,subsetN:2,above:2,below:2,missing:1,grouped:[["Rural",150],["Metro",50],["Coast",40]],counts:[["Metro",3],["Rural",2],["Coast",1]],distinctGroups:3,nonMatch:90}
};
export const accuracyCases=Object.entries(details).flatMap(([dataset,d])=>{
 const {group:g,metric:m,id,filter:f,threshold:t}=d;
 const entries=[
 ["row-count","How many rows are there in the dataset?",[[d.rows]]],
 ["valid-count","Number of non-missing "+m,[[d.valid]]],
 ["distinct","Count distinct "+id,[[d.distinct]]],
 ["sum","What is the total "+m+"?",[[d.total]]],
 ["average","Calculate the average "+m,[[d.avg]]],
 ["minimum","Find the minimum "+m,[[d.min]]],
 ["maximum","Show me the maximum "+m,[[d.max]]],
 ["filtered-sum","Sum of "+m+" where "+g+" = '"+f+"'",[[d.subset]]],
 ["filtered-count","Count records where "+g+" = '"+f+"'",[[d.subsetN]]],
 ["above-threshold","Count rows where "+m+" > "+t,[[d.above]]],
 ["below-threshold","Count rows where "+m+" < "+t,[[d.below]]],
 ["missing","Count records where "+m+" is missing",[[d.missing]]],
 ["grouped-sum","Total "+m+" by "+g+", highest to lowest",d.grouped],
 ["grouped-count","Row count grouped by "+g+", highest to lowest",d.counts],
 ["top-group","Total "+m+" by "+g+", highest to lowest, top 1",d.grouped.slice(0,1)],
 ["distinct-groups","Number of distinct "+g,[[d.distinctGroups]]],
 ["nonmatch","Total "+m+" where "+g+" != '"+f+"'",[[d.nonMatch]]],
 ["no-match","Sum of "+m+" where "+g+" = 'NO SUCH VALUE'",[[null]]]
 ];
 return entries.map(([category,question,expected])=>({id:dataset+"-"+category,dataset,category,question,expected}));
});
