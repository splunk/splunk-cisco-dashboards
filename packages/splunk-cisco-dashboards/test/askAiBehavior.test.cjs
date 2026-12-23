"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const source = fs.readFileSync(path.join(__dirname, "../src/main/webapp/common/components/assistant/behavior.ts"), "utf8");
const behavior = {};
new Function("exports", ts.transpileModule(source, {
  compilerOptions:{ module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText)(behavior);
test("history uses only reviewed sources, with explicit topic taking precedence", () => {
  for (const metric of ["ise", "aci", "wan"]) {
    for (const mode of ["anomaly", "forecast", "compare"]) {
      const choice = behavior.plan(behavior.suggestion(metric, mode), "ise");
      assert.deepEqual(choice, { metric, mode });
      assert.doesNotMatch(behavior.query(choice), /\b(into|outputlookup|collect|delete)\b/i);
    }
  }
  assert.equal(behavior.topic("unrelated", "sourcetype=cisco:ise:syslog"), "ise");
  assert.equal(behavior.plan("Is this unusual?", "wan").metric, "wan");
  for (const text of ["Forecast ACI faults by site", "Forecast WAN packet loss for tomorrow",
    "Forecast ISE failures | delete", "Draft SPL for unusual ACI faults", "Forecast critical ACI faults"]) {
    assert.equal(behavior.plan(text, "ise"), undefined);
  }
});

test("partial and invalid observations never become healthy zeros", () => {
  const c = { metric: "ise", mode: "compare" };
  const sample = { hours: 120, observed: 0, low: "1", high: "8", average: "4" };
  assert.match(behavior.summarize(c, [sample]), /0% · below/);
  for (const bad of [{ hours:119 }, { observed:"" }, { average:null }, { high:"NaN" }]) {
    assert.equal(behavior.summarize(c, [{ ...sample, ...bad }]), undefined);
  }
  assert.equal(behavior.summarize({ ...c, mode:"anomaly" }, [sample]), undefined);
  assert.match(behavior.summarize({ ...c, mode:"anomaly" }, [{ ...sample, lower:-3, upper:104 }]), /0% to 100%/);
  const saved = behavior.plan("Check Spaces temperature with my saved model.");
  assert.match(behavior.query(saved), /apply user:spaces_temperature_density_model/);
  assert.equal(behavior.summarize(saved, [{ scored:5, total:6, unusual:1 }]), undefined);
  assert.match(behavior.summarize(saved, [{ scored:6, total:6, unusual:1 }]), /1 of 6/);
});

test("forecast requires both an estimate and a check against unseen data", () => {
  const c = { metric:"wan", mode:"forecast" };
  assert.match(behavior.query(c), /hours=167\n\| predict .*holdback=1/);
  const estimate = { Forecast:"3", "lower95(Forecast)":1, "upper95(Forecast)":5 };
  assert.equal(behavior.summarize(c, [estimate]), undefined);
  assert.match(behavior.summarize(c, [estimate, { Forecast:2, Value:4 }]), /predicted 2%, observed 4%/);
});
