import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach,beforeEach,describe,expect,it,vi } from "vitest";
import { AdvancedShowcase } from "./AdvancedShowcase";
import { takeLaunch } from "../lib/workspaceLaunch";
import { statsDemo,outlierDemo,trendDemo } from "../lib/showcaseDemo";

describe("homepage advanced capability showcase",()=>{
  let host:HTMLDivElement,root:Root;
  const open=vi.fn();
  beforeEach(()=>{
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
    host=document.createElement("div");document.body.append(host);root=createRoot(host);
    act(()=>root.render(createElement(AdvancedShowcase,{open})));
  });
  afterEach(()=>{
    act(()=>root.unmount());host.remove();takeLaunch();vi.unstubAllGlobals();vi.clearAllMocks();
  });
  function click(text:string) {
    const button=[...host.querySelectorAll("button")].find(b=>b.textContent?.trim()===text);
    expect(button).toBeDefined();act(()=>button!.click());
  }
  it("preserves the real local calculations used by workspace examples",()=>{
    expect(trendDemo.forecast.map(x=>x.value)).toEqual([80,88,96]);
    expect(trendDemo.validation).toMatchObject({trendMAE:0,naiveMAE:8});
    expect(statsDemo.median).toBe(17);
    expect(outlierDemo).toMatchObject({count:1,lower:9,upper:25,rows:[{row:9,value:72,side:"High"}]});
    expect(host.textContent).toContain("50%");
  });
  it("shows only five selected flagship capabilities in one group",()=>{
    expect([...host.querySelectorAll(".showcase-tabs button")].map(b=>b.textContent)).toEqual(["Verified task graphs","Semantic intelligence","Analytical memory","Multi-dataset analysis","Result provenance"]);
    expect(host.querySelector(".showcase-secondary")).toBeNull();
  });
  it("switches through the five previews",()=>{
    for(const [label,heading] of [["Semantic intelligence","Understand before calculating."],["Analytical memory","Continue the thought."],["Multi-dataset analysis","Connect the evidence."],["Result provenance","Make every result inspectable."],["Verified task graphs","Follow the execution."]]) {
      click(label);expect(host.querySelector("h3")?.textContent).toBe(heading);
      expect(host.querySelector('[aria-pressed="true"]')?.textContent).toBe(label);
    }
  });
  it("routes contextual and join examples to the appropriate workspace",()=>{
    click("Analytical memory");click("Try with example data");
    expect(takeLaunch()?.question).toBe("Total revenue where region = 'North'");
    click("Multi-dataset analysis");click("Try with example data");expect(takeLaunch()?.target).toBe("lab");
  });
  it("launches semantic, provenance and task graph examples",()=>{
    click("Semantic intelligence");click("Try with example data");
    expect(takeLaunch()?.file.name).toBe("revenue-metrics-demo.csv");
    click("Result provenance");click("Try with example data");
    expect(takeLaunch()?.question).toBe("Total revenue");
    click("Verified task graphs");click("Try with example data");
    expect(takeLaunch()).toMatchObject({question:"What percentage of rows have revenue above its average?"});
  });
});
