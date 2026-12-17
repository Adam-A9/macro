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
});
