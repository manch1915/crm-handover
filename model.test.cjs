const test = require("node:test");
const assert = require("node:assert/strict");
const { source, destination, reconcile, recordMatched, exportFiles } = require("./model.js");
const resolved = { "A-22": "AC-420", "N-35/contact": "PE-061" };

test("equal source entity counts do not excuse broken relationships", () => {
  const result = reconcile();
  assert.deepEqual(result.counts.map(c => c.source), [3, 3, 3, 3]);
  assert.equal(result.edges.length, 12);
  assert.equal(result.edges.filter(edge => edge.ok).length, 9);
  assert.throws(() => exportFiles(result));
});
test("a wrong duplicate or orphan replacement blocks verification", () => {
  for (const override of [{ "A-22": "AC-427" }, { "N-35/contact": "PE-051" }, { "N-35/contact": "AC-433" }]) {
    const result = reconcile({ ...resolved, ...override });
    assert.equal(result.passed, false);
    assert.ok(result.edges.some(edge => !edge.ok));
  }
});
test("verification checks contacts, deal ownership and notes and accounts for the spare company", () => {
  const result = reconcile(resolved);
  assert.equal(result.passed, true);
  const { csv, report } = exportFiles(result);
  assert.equal(csv.trim().split("\r\n").length, 13);
  assert.equal(report.relationships.filter(edge => edge.ok).length, 12);
  assert.deepEqual(report.unused_destination_records.map(row => row.id), ["AC-427"]);
  assert.deepEqual(report.relationships.find(edge => edge.missing), {child:"N-35",kind:"contact",oldParent:"C-09",missing:true,expected:"PE-061",actual:"PE-061",ok:true});
});
test("missing records and two sources landing on one destination both fail", () => {
  assert.equal(reconcile(resolved,source,destination.filter(row => row.id !== "NT-741")).passed,false);
  assert.equal(reconcile(resolved,[...source,{...source[0],id:"A-99"}],destination).passed,false);
});
test("a company with conflicting dependent links stays under review until corrected", () => {
  for (const [companyId, expected] of [[undefined, false], ["AC-427", false], ["AC-420", true]]) {
    const result = reconcile({ ...resolved, "A-22": companyId });
    for (const id of ["A-22", "C-22", "D-22"]) {
      const entry = result.mapping.find(item => item.row.id === id);
      assert.equal(recordMatched(result, entry), expected, id);
    }
    assert.equal(recordMatched(result, result.mapping.find(item => item.row.id === "N-22")), true);
  }
});
