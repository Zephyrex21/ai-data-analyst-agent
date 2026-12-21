import { expect, it } from "vitest";
import { histogram, numericFields } from "./distribution";
const data = { columns:["x","name"], rows:[0,1,2,3,null].map(x=>({x,name:"a"})) };
it("bins numeric results, keeping zero and the upper edge but excluding missing values",()=>{
  expect(numericFields(data)).toEqual(["x"]);
  expect(histogram(data,"x").map(b=>b.count)).toEqual([2,2]);
});
it("supports constant values and empty selections",()=>{
  expect(histogram({...data,rows:[{x:5},{x:5}]},"x")).toEqual([{range:"5",count:2}]);
  expect(histogram({...data,rows:[]},"x")).toEqual([]);
});
