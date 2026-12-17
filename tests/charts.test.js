describe('clipRange (2020–21 spikes)', () => {
  // Monthly series 2015–2024: steady around 150 with a pandemic plunge.
  const monthly = [];
  for (let y = 2015; y <= 2024; y++) {
    for (let m = 1; m <= 12; m++) {
      const date = y + '-' + String(m).padStart(2, '0') + '-01';
      let value = 150 + (m % 3) * 20;
      if (date === '2020-04-01') value = -20500;
      if (date === '2020-06-01') value = 4500;
      monthly.push({ date, value });
    }
  }

  it('scales the axis to readings outside 2020–21 when the spike dominates', () => {
    const r = clipRange(monthly);
    assert.isNotNull(r);
    assert.isAtMost(r.max, 250); assert.isAtLeast(r.max, 190);
    assert.isAtLeast(r.min, 0);  assert.isAtMost(r.min, 150);
  });

  it('labels the most extreme point on each side that runs off the chart', () => {
    const pts = clippedExtremes(monthly, clipRange(monthly));
    assert.deepEqual(pts.map(p => [p.side, p.date, p.value]),
      [['top', '2020-06-01', 4500], ['bottom', '2020-04-01', -20500]]);
  });

  it('leaves charts alone when 2020 is within the normal range', () => {
    const calm = monthly.map(d => ({ date: d.date, value: d.date.startsWith('2020') ? 160 : d.value }));
    assert.isNull(clipRange(calm));
  });

  it('leaves windows that do not include 2020–21 alone', () => {
    assert.isNull(clipRange(monthly.filter(d => d.date >= '2022-01-01')));
  });

  it('keeps a reference line (e.g. a 2% target) inside the clipped axis', () => {
    const r = clipRange(monthly, { value: 500 });
    assert.isAtLeast(r.max, 500);
  });
});
