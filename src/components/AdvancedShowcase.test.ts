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
  it("uses real local calculations for the synthetic samples",()=>{
    expect(trendDemo.forecast.map(x=>x.value)).toEqual([80,88,96]);
    expect(trendDemo.validation).toMatchObject({trendMAE:0,naiveMAE:8});
    expect(statsDemo.median).toBe(17);
    expect(outlierDemo).toMatchObject({count:1,lower:9,upper:25,rows:[{row:9,value:72,side:"High"}]});
    expect(host.textContent).toContain("50%");
    click("Forecasting");expect(host.textContent).toContain("96");
  });
  it("switches through analytical tool previews",()=>{
    for(const [label,heading] of [["Anomaly detection","Find unusual observations."],["Statistical analysis","Understand the distribution."],["Reports & replay","Make the analysis reproducible."],["Data preparation","Prepare data with confidence."],["Verified task graphs","Follow the execution."],["Forecasting","Explore what may come next."]]) {
      click(label);expect(host.querySelector("h3")?.textContent).toBe(heading);
      expect(host.querySelector('[aria-pressed="true"]')?.textContent).toBe(label);
    }
  });
  it("shows the new flagship capability previews and launches working examples",()=>{
    for (const label of ["Semantic intelligence","Analytical memory","Multi-dataset analysis","Proactive insights","Result provenance","Reproducible evaluation"]) {click(label);expect(host.querySelector('[aria-pressed="true"]')?.textContent).toBe(label);}
    expect(host.textContent).toContain("26/26");
    click("Analytical memory");click("Try with example data");
    expect(takeLaunch()?.question).toBe("Total revenue where region = 'North'");
    click("Multi-dataset analysis");click("Try with example data");expect(takeLaunch()?.target).toBe("lab");
  });
  it("opens a real demo file in advanced analysis without asking a model",()=>{
    click("Anomaly detection");click("Try with example data");
    const launch=takeLaunch();
    expect(open).toHaveBeenCalledOnce();
    expect(launch).toMatchObject({target:"advanced",question:"",sample:false});
    expect(launch?.file.name).toBe("measurements-demo.csv");
  });
  it("routes cleaning and agent examples to the correct workspace mode",()=>{
    click("Data preparation");click("Try with example data");
    expect(takeLaunch()).toMatchObject({target:"studio",question:""});
    click("Verified task graphs");click("Try with example data");
    expect(takeLaunch()).toMatchObject({question:"What percentage of rows have revenue above its average?"});
  });
});
