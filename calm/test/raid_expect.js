/* What the head's RAID log fact should say (December 5), written out again from the engine's rules (rdcore.js,
   "RAID log") rather than taken from mods/raid: the suites that check the head use it (sc_shell, audit_a1).

     raidExpect(RD, docs, doc, objId, today, orders) -> { value, detail, tone, att: { r, a, i, d }, n }

   docs: every division's document (a dependency's stage-gate may be in another); orders: { late, risk }, the open
   orders the objective takes that are late or at risk by the Orders app's words (Sales; leave out elsewhere). */
module.exports = function raidExpect(RD, docs, d, objId, td, orders) {
  const gate = (id) => { for (const k of Object.keys(docs)) { const g = ((docs[k] || {}).stageGates || []).find((x) => x.id === id); if (g) return g; } return null; };
  const passed = (gid) => { const g = (d.stageGates || []).find((x) => x.id === gid); const c = g ? RD.classifyGate(g, td) : ''; return c === 'passed' || c === 'passed-late'; };
  const roll = RD.fmeaRollup(RD.fmeaProblemsFor(d, objId), passed);
  const mine = (key) => (d[key] || []).filter((x) => x && x.objectiveId === objId);
  const as = mine('assumptions'), is = mine('issues'), ds = mine('dependencies');
  const dk = ds.map((x) => RD.raidDepState(x, x.src && x.src.kind === 'gate' ? gate(x.src.id) : null, td).key);
  const o = orders || { late: 0, risk: 0 };
  const att = {
    r: roll.openHigh,
    a: as.filter((a) => RD.raidAssumptionAttention(d, a, td)).length,
    i: is.filter((i) => RD.raidIssueAttention(i, td)).length,
    d: dk.filter((k) => k === 'late' || k === 'risk').length + o.late + o.risk
  };
  const total = att.r + att.a + att.i + att.d, n = roll.total + as.length + is.length + ds.length;
  const dLate = dk.filter((k) => k === 'late').length + o.late;
  return {
    value: String(total),
    detail: n ? (total === 1 ? 'needs' : 'need') + ' attention, of ' + n + (n === 1 ? ' item' : ' items') : 'Nothing logged yet',
    tone: att.r || att.i || dLate ? 'bad' : total ? 'warn' : n ? 'ok' : 'none',
    att: att, n: n
  };
};
