/* RAID log sample (December 5, 2026): assumptions, issues and dependencies for the electrolyzer short-stack
   objective (Execution) and the utility-pilot objective (Sales); their risks are the FMEA's own seed. Every way an
   item can stand is here: an assumption overdue, one that holds, one proved wrong with an issue raised; an issue from
   an FMEA cause, one from an assumption, one from a dependency, one resolved; dependencies late, at risk, on track
   and delivered, on a stage-gate in another division and on someone outside; one dependency across the apps
   (Sales on Execution's 500 h screen). */
function seed_raid(S) {
  var D = calmDay;
  var el = S.docs['EXEC-DIV-EL'], bd = S.docs['BIZ-DIV-BD'];
  var EL = 'OBJ-EL-2026Q4-01', BD = 'OBJ-BD-2026Q4-01';
  var id = function (k, obj, n) { return k + '_' + obj + '_' + n; };
  if (el) {
    el.assumptions = [
      { aid: id('a', EL, 1), objectiveId: EL, no: 1, text: 'The 500 h screen at 80 °C predicts the 1,000 h decay rate within 10%',
        rides: 'Calling the stack qualified at SG-A2 instead of waiting for the 1,000 h hold', owner: 'toru@celadyne.com', checkBy: D('2026-11-13'),
        how: 'Compare the 500 h decay slope with the 1,000 h run on the 2025 Tera stack', status: 'check' },
      { aid: id('a', EL, 2), objectiveId: EL, no: 2, text: 'EPDM gaskets don’t leach into the loop water at 80 °C',
        rides: 'The water-quality limits in the durability protocol', owner: 'priya@celadyne.com', checkBy: D('2026-10-09'),
        how: 'ICP-MS on the loop water after 200 h', status: 'holds', decided: D('2026-10-09'), decidedBy: 'priya@celadyne.com',
        outcome: 'No calcium, zinc or sulfur above the blank after 200 h' },
      { aid: id('a', EL, 3), objectiveId: EL, no: 3, text: 'Test stand 2 is free for the 1,000 h hold from November 2',
        rides: 'SG-A3, the 1,000 h endurance hold', owner: 'toru@celadyne.com', checkBy: D('2026-10-15'),
        how: 'Confirm the booking with Erin', status: 'wrong', decided: D('2026-10-12'), decidedBy: 'toru@celadyne.com',
        outcome: 'Coating trials have it booked until November 16', follow: { kind: 'issue', id: id('i', EL, 2) } },
      { aid: id('a', EL, 4), objectiveId: EL, no: 4, text: 'The second PTL source ships spares within 6 weeks of an order',
        rides: 'A rebuild in time for the 1,000 h hold if cell 7 has to come apart', owner: 'priya@celadyne.com', checkBy: D('2026-10-09'),
        how: 'Get the lead time from the supplier in writing', status: 'check' }
    ];
    el.issues = [
      { iid: id('i', EL, 1), objectiveId: EL, no: 1, title: 'Cell 7 climbed another 15 mV after the 100 h re-torque',
        detail: 'It now runs 55 mV above the stack average; the other nine cells are flat.', priority: 'high', owner: 'toru@celadyne.com',
        raised: D('2026-10-09'), raisedBy: 'toru@celadyne.com', target: D('2026-10-16'), status: 'progress',
        next: 'Pull cell 7 and check PTL contact pressure with pressure film', blocks: ['KR-EL-2026Q4-01-1', 'SG-EL-2026Q4-01-2'],
        from: { kind: 'risk', rid: 'r_el_cell7', cid: 'c_el_c7_1' } },
      { iid: id('i', EL, 2), objectiveId: EL, no: 2, title: 'Test stand 2 is booked by coating trials until November 16',
        detail: '', priority: 'med', owner: 'corey@celadyne.com', raised: D('2026-10-12'), raisedBy: 'toru@celadyne.com', target: D('2026-10-20'),
        status: 'open', next: 'Ask Erin whether the coating trials can move to stand 3', blocks: ['SG-EL-2026Q4-01-3'],
        from: { kind: 'assumption', aid: id('a', EL, 3) } },
      { iid: id('i', EL, 3), objectiveId: EL, no: 3, title: 'The 1% H₂-in-O₂ calibration gas is back-ordered',
        detail: '', priority: 'low', owner: 'priya@celadyne.com', raised: D('2026-10-05'), raisedBy: 'priya@celadyne.com', target: D('2026-10-12'),
        status: 'open', next: 'Borrow a cylinder from the fuel-cell lab until ours arrives', blocks: ['KR-EL-2026Q4-01-3'],
        from: { kind: 'dependency', did: id('d', EL, 3) } },
      { iid: id('i', EL, 4), objectiveId: EL, no: 4, title: 'The leak-test fixture cracked at 25 bar',
        detail: '', priority: 'high', owner: 'ken@celadyne.com', raised: D('2026-09-24'), raisedBy: 'ken@celadyne.com', target: D('2026-09-30'),
        status: 'resolved', resolvedOn: D('2026-09-29'), resolution: 'Replaced with the stainless fixture; the stack held 30 bar on September 30',
        next: '', blocks: ['SG-EL-2026Q4-01-1'], from: null }
    ];
    el.raidSeq[EL] = { a: 4, i: 4, d: 4 };
    el.dependencies = [
      { did: id('d', EL, 1), objectiveId: EL, no: 1, what: 'Second-source bipolar plates for the rebuild',
        src: { kind: 'gate', id: 'SG-EL-2026Q4-02-2' }, neededBy: D('2026-10-30'), owner: 'toru@celadyne.com', note: '' },
      { did: id('d', EL, 2), objectiveId: EL, no: 2, what: 'Membrane from the 50 m run for the 1,000 h stack',
        src: { kind: 'gate', id: 'SG-FC-2026Q4-01-3' }, neededBy: D('2026-11-02'), owner: 'toru@celadyne.com', note: 'Ten sheets, 15 × 15 cm' },
      { did: id('d', EL, 3), objectiveId: EL, no: 3, what: '1% H₂-in-O₂ calibration gas',
        src: { kind: 'outside', name: 'Basin Specialty Gases', promised: D('2026-10-21') }, neededBy: D('2026-10-26'), owner: 'priya@celadyne.com', note: '' },
      { did: id('d', EL, 4), objectiveId: EL, no: 4, what: 'The frozen PTL spec for the stack build',
        src: { kind: 'gate', id: 'SG-EL-2026Q4-02-1' }, neededBy: D('2026-10-15'), owner: 'toru@celadyne.com', note: '' }
    ];
  }
  if (bd) {
    bd.assumptions = [
      { aid: id('a', BD, 1), objectiveId: BD, no: 1, text: 'Each utility pays half the pilot’s capital cost',
        rides: 'KR2’s $4.5 M qualified pipeline', owner: 'sam@celadyne.com', checkBy: D('2026-11-06'),
        how: 'Confirm the cost split in each signed term sheet', status: 'check' },
      { aid: id('a', BD, 2), objectiveId: BD, no: 2, text: 'Pilot pricing holds at $1,850 per kW through Q1',
        rides: 'The margin in every pilot proposal', owner: 'sam@celadyne.com', checkBy: D('2026-10-09'),
        how: 'Approve it with the standard term sheet', status: 'holds', decided: D('2026-10-08'), decidedBy: 'dana@celadyne.com',
        outcome: 'Approved with the standard pilot term sheet (SG-A1)' },
      { aid: id('a', BD, 3), objectiveId: BD, no: 3, text: 'Ironwood signs before its year-end spending freeze',
        rides: 'The third of three pilots this quarter (KR-M1)', owner: 'sam@celadyne.com', checkBy: D('2026-10-30'),
        how: 'Ask Ironwood’s procurement lead for their signing calendar', status: 'wrong', decided: D('2026-10-11'), decidedBy: 'sam@celadyne.com',
        outcome: 'Their board meets on February 4; nothing signs before then', follow: { kind: 'issue', id: id('i', BD, 2) } }
    ];
    bd.issues = [
      { iid: id('i', BD, 1), objectiveId: BD, no: 1, title: 'Tamarack wants new terms after its rate case',
        detail: 'Their regulator capped pilot spending at $2 M a year.', priority: 'high', owner: 'sam@celadyne.com',
        raised: D('2026-10-07'), raisedBy: 'sam@celadyne.com', target: D('2026-10-23'), status: 'progress',
        next: 'Send a revised term sheet that spreads the capital cost over two years', blocks: ['KR-BD-2026Q4-01-1'], from: null },
      { iid: id('i', BD, 2), objectiveId: BD, no: 2, title: 'Ironwood’s pilot waits for its February board meeting',
        detail: '', priority: 'med', owner: 'sam@celadyne.com', raised: D('2026-10-11'), raisedBy: 'sam@celadyne.com', target: D('2026-10-30'),
        status: 'open', next: 'Line up a fourth prospect to keep three pilots this quarter', blocks: ['KR-BD-2026Q4-01-1'],
        from: { kind: 'assumption', aid: id('a', BD, 3) } }
    ];
    bd.raidSeq[BD] = { a: 3, i: 2, d: 2 };
    bd.dependencies = [
      { did: id('d', BD, 1), objectiveId: BD, no: 1, what: '500 h durability data for the pilot proposals',
        src: { kind: 'gate', id: 'SG-EL-2026Q4-01-2' }, neededBy: D('2026-11-20'), owner: 'sam@celadyne.com',
        note: 'Decay rate and crossover at 80 °C, in the customer summary format' },
      { did: id('d', BD, 2), objectiveId: BD, no: 2, what: 'Ironwood’s feeder hosting-capacity study',
        src: { kind: 'outside', name: 'Ironwood Industrial', promised: D('2026-11-12') }, neededBy: D('2026-11-06'), owner: 'sam@celadyne.com',
        note: 'Sets how large the pilot can be' }
    ];
  }
}
