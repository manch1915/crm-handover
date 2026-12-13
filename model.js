/* The two snapshots are synthetic and deliberately disagree. */
(function (host) {
  "use strict";

  const types = ["Company", "Contact", "Deal", "Note"];
  const record = (id, type, name, key, links = {}) => ({ id, type, name, key, links });
  const source = [
    record("A-14", "Company", "Pine Works", "pine"),
    record("A-22", "Company", "Fieldwork Studio", "fieldwork"),
    record("A-35", "Company", "Clay House", "clay"),
    record("C-14", "Contact", "Jules Reed", "jr", { company: "A-14" }),
    record("C-22", "Contact", "Nora Bell", "nb", { company: "A-22" }),
    record("C-35", "Contact", "Eli Ward", "ew", { company: "A-35" }),
    record("D-14", "Deal", "Workshop fit-out", "fit-out", { company: "A-14", contact: "C-14" }),
    record("D-22", "Deal", "Studio renewal", "renewal", { company: "A-22", contact: "C-22" }),
    record("D-35", "Deal", "Kiln service", "kiln", { company: "A-35", contact: "C-35" }),
    record("N-14", "Note", "Site measurements", "dimensions", { deal: "D-14" }),
    record("N-22", "Note", "Renewal call", "renewal-call", { deal: "D-22" }),
    record("N-35", "Note", "Delivery window", "window", { contact: "C-09" })
  ];
  const destination = [
    record("AC-411", "Company", "Pine Works", "pine"),
    record("AC-420", "Company", "Fieldwork Studio", "fieldwork"),
    record("AC-427", "Company", "Fieldwork Archive", "fieldwork"),
    record("AC-433", "Company", "Clay House", "clay"),
    record("PE-051", "Contact", "Jules Reed", "jr", { company: "AC-411" }),
    record("PE-056", "Contact", "Nora Bell", "nb", { company: "AC-420" }),
    record("PE-061", "Contact", "Eli Ward", "ew", { company: "AC-433" }),
    record("OP-201", "Deal", "Workshop fit-out", "fit-out", { company: "AC-411", contact: "PE-051" }),
    record("OP-208", "Deal", "Studio renewal", "renewal", { company: "AC-420", contact: "PE-056" }),
    record("OP-217", "Deal", "Kiln service", "kiln", { company: "AC-433", contact: "PE-061" }),
    record("NT-741", "Note", "Site measurements", "dimensions", { deal: "OP-201" }),
    record("NT-752", "Note", "Renewal call", "renewal-call", { deal: "OP-208" }),
    record("NT-763", "Note", "Delivery window", "window", { contact: "PE-061" })
  ];

  function reconcile(choices = {}, from = source, to = destination) {
    const byId = new Map(to.map(row => [row.id, row]));
    const mapping = from.map(row => {
      const candidates = to.filter(item => item.type === row.type && item.key === row.key);
      const match = candidates.length === 1 ? candidates[0] : candidates.find(item => item.id === choices[row.id]);
      return { row, candidates, target: match || null };
    });
    const bySource = new Map(mapping.map(entry => [entry.row.id, entry]));
    const edges = [];
    for (const entry of mapping) {
      for (const [kind, oldParent] of Object.entries(entry.row.links)) {
        const originalParent = bySource.get(oldParent);
        const replacement = byId.get(choices[entry.row.id + "/" + kind]);
        const expected = originalParent ? originalParent.target : replacement;
        const actual = entry.target?.links[kind];
        const targetType = kind.charAt(0).toUpperCase() + kind.slice(1);
        const validType = expected?.type === targetType;
        const ok = Boolean(validType && expected.id === actual);
        edges.push({
          child: entry.row.id, kind, oldParent, missing: !originalParent,
          expected: validType ? expected.id : null, actual: actual || null, ok
        });
      }
    }
    const uniqueTargets = new Set(mapping.filter(entry => entry.target).map(entry => entry.target.id));
    const counts = types.map(type => ({
      type, source: from.filter(item => item.type === type).length,
      destination: to.filter(item => item.type === type).length,
      matched: new Set(mapping.filter(entry => entry.row.type === type && entry.target).map(entry => entry.target.id)).size
    }));
    const passed = mapping.length > 0 && uniqueTargets.size === mapping.length && edges.every(edge => edge.ok);
    return { mapping, edges, counts, passed, unused: to.filter(item => !uniqueTargets.has(item.id)) };
  }

  function recordMatched(result, entry) {
    if (!entry.target) return false;
    const id = entry.row.id;
    return !result.edges.some(edge => !edge.ok && (edge.child === id || edge.oldParent === id));
  }

  function exportFiles(result) {
    if (!result.passed) throw new Error("Verify every record and relationship before exporting.");
    const records = result.mapping.map(({ row, target }) => ({
      type: row.type, source_id: row.id, destination_id: target.id, name: row.name
    }));
    const quote = value => '"' + String(value).replaceAll('"', '""') + '"';
    const keys = ["type", "source_id", "destination_id", "name"];
    const csv = [keys, ...records.map(row => keys.map(key => row[key]))]
      .map(fields => fields.map(quote).join(",")).join("\r\n") + "\r\n";
    const report = {
      dataset: "Fictional workshop network", verification: "passed", counts: result.counts, records,
      relationships: result.edges, unused_destination_records: result.unused.map(row => ({ id: row.id, type: row.type, name: row.name }))
    };
    return { csv, report };
  }

  const api = { types, source, destination, reconcile, recordMatched, exportFiles };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else host.Handover = api;
})(globalThis);
