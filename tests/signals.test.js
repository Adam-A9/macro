describe('signals', () => {
  const zones = [[-0.7, 'bad', 'Recession signal'], [0, 'neutral', 'Below trend'], [Infinity, 'good', 'Above trend']];

  it('puts a reading in the first zone it is below', () => {
    assert.equal(signalVerdict(zones, -1.2).tone, 'bad');
    assert.equal(signalVerdict(zones, -0.7).text, 'Below trend');   // a threshold belongs to the zone above it
    assert.equal(signalVerdict(zones, 0.05).tone, 'good');
  });

  it('places readings on the gauge and clamps them to its ends', () => {
    assert.closeTo(gaugePos([-2, 1], -0.5), 50, 1e-9);
    assert.equal(gaugePos([-2, 1], -5), 0);
    assert.equal(gaugePos([-2, 1], 3), 100);
  });

  it('adds unemployment and CPI inflation on matching dates for the misery index', () => {
    const u = [{ date: '2026-09-01', value: 4.1 }, { date: '2026-10-01', value: 4.0 }, { date: '2026-11-01', value: 4.0 }];
    const cpi = [{ date: '2026-10-01', value: 3.5 }, { date: '2026-11-01', value: 3.7 }];
    const m = miseryIndex(u, cpi);
    assert.deepEqual(m.obs.map(d => [d.date, +d.value.toFixed(1)]), [['2026-10-01', 7.5], ['2026-11-01', 7.7]]);
    assert.closeTo(m.avg, 7.6, 1e-9);
  });

  it('formats signs and units like the rest of the site', () => {
    assert.equal(sigFormat(-0.05, { decimals: 2, sign: true }), '−0.05');
    assert.equal(sigFormat(2.14, { decimals: 2, unit: '%', sign: true }), '+2.14%');
    assert.equal(sigFormat(186, { decimals: 0 }), '186');
  });

  const ob = (pairs) => pairs.map(([date, value]) => ({ date, value }));

  it('combines two series only on dates they share', () => {
    const a = ob([['2026-09-01', 5], ['2026-10-01', 6], ['2026-11-01', 7]]);
    const b = ob([['2026-10-01', 2], ['2026-11-01', 3]]);
    assert.deepEqual(combineOn(a, b, (x, y) => x - y), ob([['2026-10-01', 4], ['2026-11-01', 4]]));
    assert.isNull(combineOn(a, null, (x, y) => x));
  });

  it('measures the rise above the low of the prior window', () => {
    const r = riseFromLow(ob([['a', 200], ['b', 210], ['c', 220], ['d', 231]]), 2);
    assert.deepEqual(r.map(d => d.date), ['c', 'd']);
    assert.closeTo(r[0].value, 10, 1e-9);   // 220 vs low of 200
    assert.closeTo(r[1].value, 10, 1e-9);   // 231 vs low of 210
  });

  it('averages the last n readings', () => {
    const r = rollingMean(ob([['a', 30], ['b', 60], ['c', 90], ['d', 0]]), 3);
    assert.deepEqual(r, ob([['c', 60], ['d', 50]]));
  });

  it('sums a group up from the tones of its signals', () => {
    assert.equal(groupMood(['good', 'good', 'neutral']).text, 'Mostly positive');
    assert.equal(groupMood(['good', 'bad', 'neutral']).text, 'Mixed');
    assert.equal(groupMood(['bad', 'bad', null]).tone, 'bad');
    assert.equal(groupMood([]).text, 'No data');
  });
});
