"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const source = fs.readFileSync(path.join(__dirname, "../src/main/webapp/common/components/assistant/pipeline.ts"), "utf8");
const pipeline = {};
new Function("exports", ts.transpileModule(source, {
  compilerOptions:{ module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText)(pipeline);

test("draft steps respect quoted pipes, escaped quotes, macros, subsearches and unfinished edits", () => {
  const parts = ['index=sample "foo|bar"', '| regex message="a\\"|b"', "| eval output='field|name'",
    "| search [search index=other | table key]", "| `macro(a|b)`", "| table key output"];
  assert.deepEqual(pipeline.stages(parts.join(" ")), parts);
  for (const spl of ['index=test | regex field="oops|a', "index=test | append [ search | stats count", "a|b ]"]) {
    assert.deepEqual(pipeline.stages(spl), [spl]);
  }
  assert.deepEqual(pipeline.outputFields(parts), ["key","output"]);
  assert.deepEqual(pipeline.outputFields(pipeline.stages("index=test|stats count by transport|timechart count by transport")), []);
  assert.deepEqual(pipeline.outputFields(pipeline.stages("index=test|stats count BY region")), ["region", "count"]);
});

test("comparisons isolate only changed stages and retain the direction of every sort key", () => {
  const spl = "index=orders | stats count as orders by store | sort 10 - orders | table store orders";
  const next = spl.replace("- orders", "- revenue +store");
  assert.deepEqual(pipeline.changesBetween(spl, next), { before:["| sort 10 - orders"], after:["| sort 10 - revenue +store"] });
  assert.deepEqual(pipeline.changesBetween(spl, spl), { before:[], after:[] });
  assert.deepEqual(pipeline.changesBetween(spl, spl+" | head 1"), { before:[], after:["| head 1"] });
  assert.match(pipeline.describeStage("| sort 10 - revenue +store").text, /revenue from highest to lowest.*store ascending/);
  assert.match(pipeline.describeStage("| sort 0 +price, - store").text, /price from lowest to highest.*store descending/);
  assert.equal(pipeline.describeStage("| sort 0 price desc").text, "| sort 0 price desc");
  assert.equal(pipeline.describeStage("| sort 0 -revenue").title, "Rank the results");
});

test("field chips use the displayed names after a final rename and omit unknown mappings", () => {
  const base = "index=sample | stats count as attempts, sum(is_failed) as failures by region | eval rate=100*failures/attempts | sort -failures";
  const fields = tail => pipeline.outputFields(pipeline.stages(base + " | rename " + tail));
  assert.deepEqual(fields('region as "Region Name", attempts as "Total Auths", failures AS Failed, rate as "Fail Rate %"'),
    ["Region Name","Total Auths","Failed","Fail Rate %"]);
  assert.deepEqual(fields('unknown as anything'),[]);
  assert.deepEqual(fields('fail* as bad*'),[]);
});
