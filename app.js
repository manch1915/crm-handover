"use strict";

const { source, destination, types, reconcile, recordMatched, exportFiles } = window.Handover;
const el = id => document.getElementById(id);
const plural = { Company:"Companies", Contact:"Contacts", Deal:"Deals", Note:"Notes" };
const storeKey = "crm-handover-choices-v1";
let choices = {};
try {
  const saved = JSON.parse(localStorage.getItem(storeKey) || "{}");
  if (saved && typeof saved === "object" && !Array.isArray(saved)) choices = saved;
} catch { /* The sample also works with browser storage disabled. */ }
let verified = false;
let attempted = false;
let selectedAccount = "A-22";

function saveChoices() {
  try { localStorage.setItem(storeKey, JSON.stringify(choices)); } catch { /* Optional. */ }
}
function option(value, name) {
  const node = document.createElement("option");
  node.value = value;
  node.textContent = name;
  return node;
}
source.filter(row => row.type === "Company").forEach(row => el("account").add(option(row.id, row.name)));
el("account").value = selectedAccount;

function mapView(result) {
  const company = source.find(row => row.id === selectedAccount);
  const contact = source.find(row => row.type === "Contact" && row.links.company === company.id);
  const deal = source.find(row => row.type === "Deal" && row.links.company === company.id);
  // A note whose old contact was deleted can still be traced from its target contact.
  const mappedContact = result.mapping.find(item => item.row === contact).target;
  const note = source.find(row => row.type === "Note" && (row.links.deal === deal.id ||
    result.edges.some(edge => edge.child === row.id && edge.kind === "contact" && edge.actual === mappedContact?.id)));
  el("map-title").textContent = company.name;
  el("chain").replaceChildren();
  for (const row of [company, contact, deal, note].filter(Boolean)) {
    const entry = result.mapping.find(item => item.row === row);
    const matched = recordMatched(result, entry);
    const tile = document.createElement("div");
    tile.setAttribute("role", "listitem");
    tile.className = "node" + (matched ? "" : " is-open") + (row === note && !note.links.deal ? " detached" : "");
    tile.innerHTML = '<div class="node-head"><b></b></div><strong></strong><small></small><span class="node-status"></span>';
    tile.querySelector("b").textContent = row.type;
    tile.querySelector("strong").textContent = row.name;
    tile.querySelector(".node-status").textContent = matched ? "Matched" : "Needs review";
    const parentHint = row === note && !note.links.deal ? " · contact note" : "";
    tile.querySelector("small").textContent = row.id + " / " + (entry.target?.id || "unmapped") + parentHint;
    el("chain").append(tile);
  }
}

function buildIssue({ key, label, title, clue, options, resolved, incorrect }) {
  const card = document.createElement("article");
  card.className = "issue";
  card.innerHTML = '<div><div class="issue-heading"><i aria-hidden="true"></i><span></span></div><h3></h3></div><p class="clue"></p><div><label></label><select></select><p class="warning"></p></div>';
  const heading = card.querySelector(".issue-heading");
  heading.querySelector("i").textContent = resolved ? "✓" : "!";
  heading.querySelector("span").textContent = resolved ? label + " resolved" : label;
  heading.classList.toggle("done", resolved);
  card.querySelector("h3").textContent = title;
  card.querySelector(".clue").textContent = clue;
  const select = card.querySelector("select");
  select.id = "pick-" + key.replace("/", "-");
  const selectLabel = card.querySelector("label");
  selectLabel.htmlFor = select.id;
  selectLabel.textContent = key === "A-22" ? "Target company" : "Target contact";
  select.add(option("", "Select a record"));
  options.forEach(row => select.add(option(row.id, row.name + " (" + row.id + ")")));
  select.value = options.some(row => row.id === choices[key]) ? choices[key] : "";
  if (incorrect) card.querySelector(".warning").textContent = "This choice conflicts with the target links.";
  select.addEventListener("change", () => {
    if (select.value) choices[key] = select.value;
    else delete choices[key];
    saveChoices(); verified = false; attempted = false;
    render();
    el(select.id)?.focus();
  });
  return card;
}

function issuesView(result) {
  const collision = result.mapping.find(entry => entry.candidates.length > 1);
  const companyOK = recordMatched(result, collision);
  const orphan = result.edges.find(edge => edge.missing);
  const targetContact = destination.find(row => row.id === orphan.actual);
  const note = source.find(row => row.id === orphan.child);
  const unresolved = Number(!companyOK) + Number(!orphan.ok);
  el("issue-count").textContent = String(unresolved);
  el("issues").replaceChildren(
    buildIssue({ key: collision.row.id, label:"Duplicate company", title:"Two targets for Fieldwork Studio",
      clue:"Both companies share the source key. The migrated contact and deal point to AC-420.",
      options:collision.candidates, resolved:companyOK, incorrect:collision.target && !companyOK }),
    buildIssue({ key: orphan.child + "/" + orphan.kind, label:"Missing parent", title:"A note lost its original contact",
      clue:note.name + " references " + orphan.oldParent + ", absent from the source export. The target note belongs to " + targetContact.name + " (" + orphan.actual + ").",
      options:destination.filter(row => row.type === "Contact"), resolved:orphan.ok, incorrect:orphan.expected && !orphan.ok })
  );
}

function recordsView(result) {
  const parent = el("records");
  parent.replaceChildren();
  for (const item of result.mapping) {
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    const label = document.createElement("strong");
    const ids = document.createElement("small");
    label.textContent = item.row.name;
    ids.textContent = item.row.type + " · " + item.row.id + " → " + (item.target?.id || "Needs a match");
    summary.append(label, ids);
    details.append(summary);
    const edges = result.edges.filter(edge => edge.child === item.row.id);
    const lines = edges.length ? edges.map(edge => edge.kind + " · " + edge.oldParent + " → " + (edge.expected || "unresolved") +
      " · destination points to " + (edge.actual || "nothing") + (edge.ok ? " · verified" : " · needs review")) : ["Company record has no parent relationship."];
    for (const line of lines) {
      const p = document.createElement("p"); p.textContent = line; details.append(p);
    }
    parent.append(details);
  }
}

function render() {
  const result = reconcile(choices);
  mapView(result); issuesView(result); recordsView(result);
  el("counts").innerHTML = result.counts.map(c => "<tr><td>" + plural[c.type] + "</td><td>" + c.source + "</td><td>" + c.destination + "</td></tr>").join("");
  el("totals").innerHTML = "<tr><td>Total</td><td>" + source.length + "</td><td>" + destination.length + "</td></tr>";
  el("count-note").textContent = "The target contains one extra company.";
  const matched = result.mapping.filter(entry => entry.target).length;
  const links = result.edges.filter(edge => edge.ok).length;
  el("status").textContent = (verified ? "Verified. " : attempted ? "Review the open exceptions. " : "") +
    matched + "/" + source.length + " records mapped · " + links + "/" + result.edges.length + " relationships matched.";
  for (const id of ["csv","json"]) el(id).disabled = !verified || !result.passed;
}

function setTab(review) {
  el("queue-view").hidden = !review;
  el("mapping-view").hidden = review;
  el("review-tab").setAttribute("aria-pressed",String(review));
  el("mapping-tab").setAttribute("aria-pressed",String(!review));
}
el("review-tab").onclick = () => setTab(true);
el("mapping-tab").onclick = () => setTab(false);
el("account").onchange = event => { selectedAccount = event.target.value; mapView(reconcile(choices)); };
el("verify").onclick = () => { attempted = true; verified = reconcile(choices).passed; render(); };
el("reset").onclick = () => {
  choices = {}; saveChoices(); verified = false; attempted = false; selectedAccount = "A-22";
  el("account").value = selectedAccount; setTab(true); render();
};
function download(kind) {
  const result = reconcile(choices);
  if (!verified || !result.passed) return;
  const files = exportFiles(result);
  const content = kind === "csv" ? files.csv : JSON.stringify(files.report,null,2);
  const url = URL.createObjectURL(new Blob([content], {type:kind === "csv" ? "text/csv;charset=utf-8" : "application/json"}));
  const link = document.createElement("a");
  link.href = url; link.download = kind === "csv" ? "crm-record-mapping.csv" : "crm-handover-report.json"; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
el("csv").onclick = () => download("csv");
el("json").onclick = () => download("json");
render();
