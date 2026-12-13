# CRM Handover

CRM Handover checks whether related records still point to the right people and companies after a migration. Open `index.html` in a browser. The demo runs from local files and includes two fictional CRM snapshots. It requires no account, credentials, network or build step.

## Try the review

The source has three companies, three contacts, three deals and three notes. One extra company appears in the destination. Every entity has a new ID. A shared matching key identifies possible records across the exports.

1. Inspect Fieldwork Studio on the account map. Two target companies share its source key. Nora Bell and the studio renewal deal both point to `AC-420`. Choose that company.
2. The delivery note refers to source contact `C-09`, which is absent from the source export. The corresponding target note belongs to Eli Ward, `PE-061`. Choose that contact to document the replacement relationship.
3. Select **Verify migration**. The demo checks that all 12 source records have distinct destination records and that all 12 parent links agree with the target snapshot. The extra company remains in the report as an unused destination record.
4. Download **Mapping CSV** for the source and destination IDs or **Report JSON** for record counts, each expected and observed relationship, and unused destination records. Open **Record map** to inspect individual records.

An incorrect choice leaves verification open. Changing a decision invalidates the previous check and locks the downloads again. **Reset demo** clears the choices. Browser storage keeps choices on refresh where available. The app only reads the included snapshots and never modifies a live CRM.

## Verification

Run `node --test model.test.cjs` for the reconciliation rules. The browser check requires Python, Playwright and a Chromium browser. Run `python browser_check.py --channel chrome` to test desktop, mobile, correction of a wrong match, JSON and CSV downloads, and offline operation. Use `--capture` to regenerate the 1440 × 1200 cover directly from the initial review screen.
