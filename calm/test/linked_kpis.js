/* Linked KPIs for model and product scores (December 16; claude/overview-scores-audit.md). What Corey's plan holds: model
   specifications whose KPIs link up to a product KPI, Execution KPIs that link up to the specifications, a specification
   that reads an objective KPI. Each case changes the sample's data in place (the D that C.mutate hands over), and names
   the model it moves, its product, the specification it adds and that specification's score.

     const LINKED = require('./linked_kpis');
     s.c.mutate((D) => LINKED.chain.apply(D), { quiet: true });

   Planning used to score a model over the Product spec documents alone, so in each of these it read the model lower
   than Product spec's model page: 75 for 95, and 62 for 79. */
const DAY_MS = 86400000;
const at = (D, d) => (D.today + d) * DAY_MS + 12 * 3600000;
/* a fifth specification on Tera 25-30-R5, Stack power at rated load, whose KPI takes its name, unit, direction and
   target from Tera stack's Rated stack power (≥ 25 kW) */
function stackPowerSpec(D) {
  const sd = D.spec['SPEC-DIV-EL'];
  sd.keyResults.push({ id: 'KR-EL-1-1-9', objectiveId: 'MDL-EL-1-1', statement: 'Stack power at rated load', trackingType: 'kpi' });
  sd.kpis.push({ id: 'KPI-EL-1-1-9-1', objectiveId: 'MDL-EL-1-1', hostType: 'keyResult', hostId: 'KR-EL-1-1-9', linkParent: 'KPI-PRD-EL-1-1', linkType: 'contribute', linkPriority: 0, name: null, direction: null, unit: null, target: null, order: 0 });
}
module.exports = {
  /* …and a key result KPI in Execution linked to it, 26.5 kW posted there */
  chain: {
    model: 'MDL-EL-1-1', product: 'PRD-EL-1', div: 'DIV-EL', spec: 'Stack power at rated load', specScore: 100,
    apply(D) {
      stackPowerSpec(D);
      const ex = D.docs['EXEC-DIV-EL'];
      ex.kpis.push({ id: 'KPI-EL-X-1', objectiveId: 'OBJ-EL-2026Q4-01', hostType: 'keyResult', hostId: 'KR-EL-2026Q4-01-1', linkParent: 'KPI-EL-1-1-9-1', linkType: 'contribute', linkPriority: 0, name: null, direction: null, unit: null, target: null, order: 5 });
      ex.kpiUpdates.push({ id: 'U-X-1', kpiId: 'KPI-EL-X-1', value: 26.5, timestamp: at(D, -2), note: '' });
    }
  },
  /* …26.5 kW posted on it in Product spec: only its target comes through the link */
  inherit: {
    model: 'MDL-EL-1-1', product: 'PRD-EL-1', div: 'DIV-EL', spec: 'Stack power at rated load', specScore: 100,
    apply(D) {
      stackPowerSpec(D);
      D.spec['SPEC-DIV-EL'].kpiUpdates.push({ id: 'U-S-1', kpiId: 'KPI-EL-1-1-9-1', value: 26.5, timestamp: at(D, -2), note: '' });
    }
  },
  /* a product KPI, Stack cost ≤ 400 $/kW, and a specification linked to it with a target of its own (≤ 450) and 300
     posted on it: its direction comes through the link (with none, it scored 0) */
  down: {
    model: 'MDL-EL-1-1', product: 'PRD-EL-1', div: 'DIV-EL', spec: 'Stack cost at volume', specScore: 100,
    apply(D) {
      const sd = D.spec['SPEC-DIV-EL'];
      D.portfolio.kpis.push({ id: 'KPI-PRD-EL-1-2', hostType: 'product', hostId: 'PRD-EL-1', name: 'Stack cost', unit: '$/kW', direction: 'down', targetType: 'demonstration', target: 400 });
      sd.keyResults.push({ id: 'KR-EL-1-1-8', objectiveId: 'MDL-EL-1-1', statement: 'Stack cost at volume', trackingType: 'kpi' });
      sd.kpis.push({ id: 'KPI-EL-1-1-8-1', objectiveId: 'MDL-EL-1-1', hostType: 'keyResult', hostId: 'KR-EL-1-1-8', linkParent: 'KPI-PRD-EL-1-2', linkType: 'contribute', linkPriority: 0, name: null, direction: null, unit: null, target: 450, order: 0 });
      sd.kpiUpdates.push({ id: 'U-S-2', kpiId: 'KPI-EL-1-1-8-1', value: 300, timestamp: at(D, -2), note: '' });
    }
  },
  /* HP6-12's new specification reads the Execution key result KPI Proton conductivity (Read from objective KPIs…) */
  sources: {
    model: 'MDL-FC-1-1', product: 'PRD-FC-1', div: 'DIV-FC', spec: 'Proton conductivity, line material', specScore: 100,
    apply(D) {
      const sd = D.spec['SPEC-DIV-FC'];
      sd.keyResults.push({ id: 'KR-FC-1-1-9', objectiveId: 'MDL-FC-1-1', statement: 'Proton conductivity, line material', trackingType: 'kpi' });
      sd.kpis.push({ id: 'KPI-FC-1-1-9-1', objectiveId: 'MDL-FC-1-1', hostType: 'keyResult', hostId: 'KR-FC-1-1-9', linkParent: null, name: 'Proton conductivity, line material', unit: 'mS/cm', direction: 'up', targetType: 'demonstration', target: 90, sources: ['KPI-FC-2026Q4-01-2-1'], order: 0 });
    }
  },
  /* Stack power at rated load with a target of its own (≥ 25 kW, no product KPI above it), and a key result KPI in
     Execution linked straight to it, 26.5 kW posted there: a sub-product row reads that reading through the KPI itself */
  direct: {
    model: 'MDL-EL-1-1', product: 'PRD-EL-1', div: 'DIV-EL', spec: 'Stack power at rated load', specScore: 100,
    apply(D) {
      const sd = D.spec['SPEC-DIV-EL'];
      sd.keyResults.push({ id: 'KR-EL-1-1-9', objectiveId: 'MDL-EL-1-1', statement: 'Stack power at rated load', trackingType: 'kpi' });
      sd.kpis.push({ id: 'KPI-EL-1-1-9-1', objectiveId: 'MDL-EL-1-1', hostType: 'keyResult', hostId: 'KR-EL-1-1-9', linkParent: null, linkType: 'contribute', linkPriority: 0, name: 'Stack power at rated load', direction: 'up', unit: 'kW', targetType: 'demonstration', target: 25, order: 0 });
      const ex = D.docs['EXEC-DIV-EL'];
      ex.kpis.push({ id: 'KPI-EL-X-1', objectiveId: 'OBJ-EL-2026Q4-01', hostType: 'keyResult', hostId: 'KR-EL-2026Q4-01-1', linkParent: 'KPI-EL-1-1-9-1', linkType: 'contribute', linkPriority: 0, name: null, direction: null, unit: null, target: null, order: 5 });
      ex.kpiUpdates.push({ id: 'U-X-1', kpiId: 'KPI-EL-X-1', value: 26.5, timestamp: at(D, -2), note: '' });
    }
  },
  /* Stack power at rated load with no reading of its own, and a Sales key result's KPI linked to it, 30 kW posted in
     Sales: Product spec reads no Sales document, so neither app counts it and the specification stays unread */
  sales: {
    model: 'MDL-EL-1-1', product: 'PRD-EL-1', div: 'DIV-EL', spec: 'Stack power at rated load', specScore: null,
    apply(D) {
      stackPowerSpec(D);
      const bz = D.docs['BIZ-DIV-BD'];
      bz.kpis.push({ id: 'KPI-BD-X-1', objectiveId: 'OBJ-BD-2026Q4-01', hostType: 'keyResult', hostId: 'KR-BD-2026Q4-01-2', linkParent: 'KPI-EL-1-1-9-1', linkType: 'contribute', linkPriority: 0, name: null, direction: null, unit: null, target: null, order: 5 });
      bz.kpiUpdates.push({ id: 'U-BD-X-1', kpiId: 'KPI-BD-X-1', value: 30, timestamp: at(D, -2), note: '' });
    }
  }
};
