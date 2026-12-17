// ─── SIGNALS PAGE ────────────────────────────────────────
// Composite indexes, each shown against its own scale: a gauge with the
// publisher's thresholds, a plain-English verdict, and a 10-year sparkline.
// Grouped by the question each one answers. Data: data/macro.json.

// zones: [upper bound, tone, verdict]; a reading falls in the first zone it is
// below. Thresholds come from each publisher unless the note says otherwise.
const SIGNAL_GROUPS = [
  { id: 'growth', question: 'Is the economy growing?', signals: [
    { series: 'ActivityIndex', name: 'Chicago Fed National Activity Index', sub: 'Chicago Fed · 3-month average',
      what: '85 monthly indicators of production, jobs, consumer spending and housing, combined into one number. Zero is trend growth.',
      decimals: 2, sign: true, scale: [-2, 1],
      marks: [[-0.7, 'Recession line'], [0, 'Trend']],
      zones: [[-0.7, 'bad', 'Recession signal: activity far below trend'], [-0.2, 'neutral', 'Growing below trend'],
              [0.2, 'neutral', 'Growing at about trend'], [Infinity, 'good', 'Growing above trend']] },
    { series: 'WeeklyIndex', name: 'Weekly Economic Index', sub: 'Dallas Fed', weekly: true,
      what: '10 weekly data points (jobless claims, retail sales, fuel use, steel output and others), scaled to read like GDP growth over the past year.',
      decimals: 2, unit: '%', scale: [-4, 6],
      marks: [[0, 'Contraction'], [2, '~2% trend*']],
      note: '*The ~2% trend is the site\'s reference for long-run US growth, not a Dallas Fed threshold.',
      zones: [[0, 'bad', 'Pointing to a shrinking economy'], [1.5, 'neutral', 'Growth below the ~2% trend'],
              [3, 'neutral', 'Growth near the ~2% trend'], [Infinity, 'good', 'Growth above the ~2% trend']] },
    { series: 'Coincident', view: 'YoY', name: 'Coincident Economic Activity Index', sub: 'Philadelphia Fed · 12-month change',
      what: 'Jobs, hours worked, unemployment and wages, combined into one index of current US activity.',
      decimals: 2, unit: '%', sign: true, scale: [-4, 6],
      marks: [[0, 'Contraction']],
      zones: [[0, 'bad', 'Activity shrinking over the past year'], [2, 'neutral', 'Activity growing modestly'],
              [Infinity, 'good', 'Activity growing solidly']] }
  ]},
  { id: 'recession', question: 'Is a recession coming?', signals: [
    { series: 'RecessionProb', name: 'Recession Probability', sub: 'Chauvet–Piger model',
      what: 'A statistical model that reads GDP, jobs, income, production and sales to estimate the odds the US is in recession right now.',
      decimals: 1, unit: '%', scale: [0, 100],
      marks: [[20, '20%'], [80, '80%: recession call']],
      zones: [[20, 'good', 'Low: no sign of recession'], [80, 'neutral', 'Elevated: watch closely'],
              [Infinity, 'bad', 'High: recession likely under way']] },
    { series: 'SahmRule', name: 'Sahm Rule', sub: 'real-time',
      what: 'How far the 3-month average unemployment rate has risen above its low of the past 12 months.',
      decimals: 2, unit: ' pp', scale: [-0.5, 1.5],
      marks: [[0.5, 'Trigger 0.50']],
      zones: [[0.3, 'good', 'Unemployment near its recent low'], [0.5, 'neutral', 'Rising, but below the trigger'],
              [Infinity, 'bad', 'Triggered: recession signal']] }
  ]},
  { id: 'stress', question: 'Are markets stressed?', signals: [
    { series: 'StressIndex', name: 'Financial Stress Index', sub: 'St. Louis Fed', weekly: true,
      what: '18 weekly market measures (interest rates, yield spreads, volatility) combined. Zero is average stress.',
      decimals: 2, sign: true, scale: [-2, 4],
      marks: [[0, 'Average']],
      note: 'Above 2 marked "high" is the site\'s cut-off; the St. Louis Fed defines only zero as average.',
      zones: [[0, 'good', 'Below-average stress'], [2, 'neutral', 'Above-average stress'], [Infinity, 'bad', 'High stress']] },
    { series: 'FinConditions', name: 'National Financial Conditions Index', sub: 'Chicago Fed', weekly: true,
      what: '105 measures of risk, credit and leverage. Negative means easier-than-average conditions for borrowing and investing.',
      decimals: 2, sign: true, scale: [-1.2, 1.5],
      marks: [[0, 'Average']],
      zones: [[0, 'good', 'Looser than average'], [0.5, 'neutral', 'Tighter than average'], [Infinity, 'bad', 'Tight: financial stress']] }
  ]},
  { id: 'labor', question: 'How strong is the labor market?', signals: [
    { series: 'LaborConditions', name: 'Labor Market Conditions Index', sub: 'Kansas City Fed · level',
      what: '24 labor indicators combined. Zero is the long-run average; momentum shows whether conditions are improving.',
      decimals: 2, sign: true, scale: [-3, 2],
      marks: [[0, 'Average']], momentum: 'LaborMomentum',
      zones: [[-1, 'bad', 'Weak labor market'], [0, 'neutral', 'Below its long-run average'],
              [Infinity, 'good', 'Stronger than its long-run average']] }
  ]},
  { id: 'uncertainty', question: 'How uncertain is the outlook?', signals: [
    { series: 'PolicyUncertainty', name: 'Economic Policy Uncertainty', sub: 'Baker, Bloom & Davis',
      what: 'How often major newspapers mention economic policy uncertainty (taxes, trade, regulation, the Fed). 100 is the 1985–2009 average.',
      decimals: 0, scale: [0, 400],
      marks: [[100, 'Average']],
      note: 'Above 150 marked "high" is the site\'s cut-off.',
      zones: [[100, 'good', 'Below-average uncertainty'], [150, 'neutral', 'Above-average uncertainty'],
              [Infinity, 'bad', 'High uncertainty']] },
    { series: 'Misery', name: 'Misery Index', sub: 'unemployment + inflation',
      what: 'The unemployment rate plus CPI inflation over the past year: a rough gauge of how hard times feel for households.',
      decimals: 1, scale: [0, 22], misery: true }
  ]}
];

function sigEscape(text) {
  return String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function sigFormat(v, s) {
  const n = Math.abs(v).toFixed(s.decimals);
  const sign = v < 0 ? '−' : (s.sign && v > 0 ? '+' : '');
  return sign + n + (s.unit || '');
}

// The zone a reading falls in: { tone, text }.
function signalVerdict(zones, v) {
  const z = zones.find(z => v < z[0]) || zones[zones.length - 1];
  return { tone: z[1], text: z[2] };
}

// Position (0–100%) of a value on a gauge's scale, clamped to the ends.
function gaugePos(scale, v) {
  return Math.max(0, Math.min(100, (v - scale[0]) / (scale[1] - scale[0]) * 100));
}

// Misery index (unemployment + CPI YoY) on the dates both exist, with its
// long-run average as the reference and zones ±1 point around it.
function miseryIndex(unemployment, cpiYoY) {
  const cpi = new Map(cpiYoY.map(d => [d.date, d.value]));
  const obs = unemployment.filter(d => cpi.has(d.date)).map(d => ({ date: d.date, value: d.value + cpi.get(d.date) }));
  const avg = obs.reduce((a, d) => a + d.value, 0) / (obs.length || 1);
  return { obs, avg };
}

// Readings shown for each signal, by series name (Misery is computed).
function signalObs(data, s) {
  if (s.misery) {
    const u = data.series.Unemployment, c = data.series.CPI;
    if (!u || !c) return null;
    const m = miseryIndex(u.obs, buildModeSeries(c.obs, c, 'YoY').obs);
    s.marks = [[m.avg, 'Avg ' + m.avg.toFixed(1)]];
    s.zones = [[m.avg - 1, 'good', 'Below its long-run average'], [m.avg + 1, 'neutral', 'About its long-run average'],
               [Infinity, 'bad', 'Above its long-run average']];
    return m.obs;
  }
  const cfg = data.series[s.series];
  if (!cfg || !cfg.obs || !cfg.obs.length) return null;
  return s.view ? buildModeSeries(cfg.obs, cfg, s.view).obs : cfg.obs;
}

function gaugeHtml(s, v) {
  let zones = '', from = s.scale[0];
  for (const [ub, tone] of s.zones) {
    const a = gaugePos(s.scale, from), b = gaugePos(s.scale, Math.min(ub, s.scale[1]));
    if (b > a) zones += '<span class="gz z-' + tone + '" style="left:' + a.toFixed(2) + '%;width:' + (b - a).toFixed(2) + '%"></span>';
    from = ub;
    if (ub >= s.scale[1]) break;
  }
  const ticks = s.marks.map(([t]) => '<span class="gtick" style="left:' + gaugePos(s.scale, t).toFixed(2) + '%"></span>').join('');
  const labels = s.marks.map(([t, l]) => '<span class="glabel" style="left:' + gaugePos(s.scale, t).toFixed(2) + '%">' + sigEscape(l) + '</span>').join('');
  const off = v < s.scale[0] ? ' off-low' : v > s.scale[1] ? ' off-high' : '';
  const ends = '<span class="gend gend-lo">' + sigFormat(s.scale[0], Object.assign({}, s, { sign: false })) + '</span>' +
               '<span class="gend gend-hi">' + sigFormat(s.scale[1], s) + '</span>';
  return '<div class="gauge" aria-hidden="true"><div class="gtrack">' + zones + ticks +
    '<span class="gdot' + off + '" style="left:' + gaugePos(s.scale, v).toFixed(2) + '%"></span></div>' +
    '<div class="glabels">' + ends + labels + '</div></div>';
}

// 10-year sparkline with the thresholds dashed. The axis spans the 2nd–98th
// percentile (plus thresholds) so the 2020 spikes don't flatten the line.
function signalSpark(obs, s) {
  const end = obs[obs.length - 1].date;
  const start = (parseInt(end.slice(0, 4), 10) - 10) + end.slice(4);
  let pts = obs.filter(d => d.date >= start);
  if (pts.length < 2) return '';
  const sorted = pts.map(d => d.value).sort((a, b) => a - b);
  let lo = sorted[Math.floor(sorted.length * 0.02)], hi = sorted[Math.ceil(sorted.length * 0.98) - 1];
  s.marks.forEach(([t]) => { lo = Math.min(lo, t); hi = Math.max(hi, t); });
  const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad;
  const W = 200, H = 40;
  const y = v => (H - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * H).toFixed(1);
  const line = pts.map((d, i) => (i / (pts.length - 1) * W).toFixed(1) + ',' + y(d.value)).join(' ');
  const refs = s.marks.map(([t]) => '<line x1="0" x2="' + W + '" y1="' + y(t) + '" y2="' + y(t) + '"/>').join('');
  return '<div class="sig-spark"><svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">' +
    '<g class="sref">' + refs + '</g><polyline points="' + line + '"/></svg>' +
    '<div class="sig-spark-dates"><span>' + pts[0].date.slice(0, 4) + '</span><span>Last 10 years</span><span>' +
    end.slice(0, 4) + '</span></div></div>';
}

function signalCardHtml(data, s) {
  const obs = signalObs(data, s);
  if (!obs || !obs.length) {
    return { tone: null, html: '<article class="sig"><header><h3>' + sigEscape(s.name) + '</h3></header><p class="empty">Data unavailable.</p></article>' };
  }
  const latest = obs[obs.length - 1];
  const verdict = signalVerdict(s.zones, latest.value);
  let momentum = '';
  if (s.momentum && data.series[s.momentum] && data.series[s.momentum].obs.length) {
    const m = data.series[s.momentum].obs.slice(-1)[0].value;
    momentum = '<span class="sig-momentum">Momentum ' + sigFormat(m, { decimals: 2, sign: true }) +
      (m > 0 ? ' · improving' : m < 0 ? ' · worsening' : ' · flat') + '</span>';
  }
  const date = s.weekly
    ? new Date(latest.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : formatObsDate(latest.date, 'long');
  const cfg = data.series[s.series];
  const src = s.misery ? 'Calculated from BLS unemployment and CPI' : (cfg ? 'FRED · ' + cfg.id : '');
  const href = s.misery ? null : 'chart.html?series=' + encodeURIComponent(s.series) + '&view=' + (s.view || 'Level');
  const html =
    '<article class="sig">' +
      '<header><div><h3>' + sigEscape(s.name) + '</h3><span class="sig-sub">' + sigEscape(s.sub) + '</span></div>' +
      '<div class="sig-val">' + sigFormat(latest.value, s) + '<span class="sig-asof">' + date + '</span></div></header>' +
      '<p class="sig-what">' + sigEscape(s.what) + '</p>' +
      gaugeHtml(s, latest.value) +
      '<div class="sig-foot"><p class="sig-verdict t-' + verdict.tone + '">' + sigEscape(verdict.text) + momentum + '</p>' +
      signalSpark(obs, s) + '</div>' +
      '<footer>' + (s.note ? '<span class="sig-note">' + sigEscape(s.note) + '</span>' : '') +
      '<span class="sig-src">' + sigEscape(src) + '</span>' +
      (href ? '<a class="sig-link" href="' + href + '" target="_blank" rel="noopener">Full history ↗</a>' : '') +
      '</footer>' +
    '</article>';
  return { tone: verdict.tone, text: verdict.text, html };
}

// Summary for the strip: the lead indicator's verdict, plus one dot per
// indicator so disagreement within a group is visible.
function renderSignals(data) {
  const strip = [], body = [];
  SIGNAL_GROUPS.forEach(g => {
    const cards = g.signals.map(s => signalCardHtml(data, s));
    const lead = cards.find(c => c.tone) || {};
    const dots = cards.map((c, i) => '<span class="sdot t-' + (c.tone || 'neutral') + '" title="' +
      sigEscape(g.signals[i].name + ': ' + (c.text || 'unavailable')) + '"></span>').join('');
    strip.push('<a class="sig-q" href="#sig-' + g.id + '"><span class="sig-q-label">' + sigEscape(g.question) + '</span>' +
      '<span class="sig-q-answer t-' + (lead.tone || 'neutral') + '">' + sigEscape(lead.text || 'Unavailable') + '</span>' +
      '<span class="sig-q-dots">' + dots + '</span></a>');
    body.push('<section class="section" id="sig-' + g.id + '"><h2 class="group-title">' + sigEscape(g.question) + '</h2>' +
      '<div class="sig-grid n' + g.signals.length + '">' + cards.map(c => c.html).join('') + '</div></section>');
  });
  document.getElementById('sigStrip').innerHTML = strip.join('');
  document.getElementById('signals').innerHTML = body.join('');
}

async function loadSignals() {
  const btn = document.getElementById('refreshBtn'), err = document.getElementById('errorMsg');
  btn.disabled = true; btn.textContent = 'Loading…';
  try {
    const data = await loadMacroData();
    renderSignals(data);
    document.getElementById('last-updated').textContent = 'Data as of ' +
      new Date(data.generated_at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    err.hidden = true;
  } catch (e) {
    err.textContent = 'Could not load data: ' + e.message; err.hidden = false;
  }
  btn.disabled = false; btn.textContent = 'Refresh';
}

window.addEventListener('DOMContentLoaded', () => {
  if (!document.getElementById('signals')) return;   // e.g. the test runner
  document.getElementById('refreshBtn').addEventListener('click', loadSignals);
  loadSignals();
});
