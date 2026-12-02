/* The Usage board half an hour off UTC (India, December 1): finer than a day its grid is the local clock's, so an
   hour runs from :00 there, not from UTC's :00 (:30 in India); the quarter and half hours line up either way.
     node test/sc_usage_tz.js out/Usage-A.dc.html */
process.env.TZ = 'Asia/Kolkata';
const { Sim, done } = require('./dc');
const s = new Sim(process.argv[2] || 'out/Usage-A.dc.html');
const U = s.ns.USG, F = s.ns.F, D = s.c.D;
const TODAY = F.iso(D.today), D0 = F.day(F.fromIso(TODAY)), AT = D.usage.at;
const H = (min) => (min < 60 ? Math.round(min) + ' min' : (Math.round(min / 6) / 10).toFixed(1) + ' h');

s.step('the sample\'s now is 4:20 PM in India, five and a half hours east of UTC', () => {
  s.eq('offset and clock', [-new Date(AT).getTimezoneOffset(), new Date(AT).getHours(), new Date(AT).getMinutes()], [330, 16, 20]);
});

s.step('Hour: the last 4 hours are 12 PM to 4 PM on the local clock, and the figures follow', () => {
  s.click('Settings', { within: 'Settings' });
  s.type('Time resolution', '1h');
  s.click('Overview', { within: 'us-pages' });
  const v = s.vals.sh.ov;
  s.eq('the sub', v.sub.split('. ')[0], D0 + ', 12 PM to 4 PM, against ' + D0 + ', 8 AM to 12 PM');
  const w = U.windowOf('1h', 4, AT, 330, TODAY), rs = U.rowsAt('1h', U.rows(D.usage.raw), U.slotRows(D.usage.slots), 330);
  const T = U.totals(rs, U.people(D.roster.users, 'corey@celadyne.com', false), w.from, w.to);
  s.eq('the tiles', v.tiles.slice(0, 4).map((t) => t.value), [String(T.people), String(T.activeDays), H(T.minutes), String(T.saves)]);
  s.eq('each local midnight by its weekday', v.ppl.labels.map((l, i) => (l.t ? i + ':' + l.t : '')).filter(Boolean), ['8:Sat', '32:Sun', '56:Mon', '80:Tue']);
  s.eq('the last bar: 3 to 4 PM', v.ppl.bars[95].aria.split(':')[0], 'Tue ' + D0 + ', 3 PM');
  s.clean('hour');
});

s.step('15 minutes: 3:15 to 4:15 PM, as anywhere', () => {
  s.click('Settings', { within: 'Settings' });
  s.type('Time resolution', '15m');
  s.click('Overview', { within: 'us-pages' });
  s.eq('the sub', s.vals.sh.ov.sub.split('. ')[0], D0 + ', 3:15 PM to 4:15 PM, against ' + D0 + ', 2:15 PM to 3:15 PM');
  s.eq('Toru\'s three quarter hours', s.vals.sh.ov.tiles.slice(0, 4).map((t) => t.value), ['1', '3', '45 min', '2']);
});

done();
