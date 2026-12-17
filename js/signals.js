// ─── SIGNALS PAGE ────────────────────────────────────────
// Many compact signal cards, each read against its own scale: name, value,
// a one-line "what it is", a gauge with thresholds, and a short verdict.
// Grouped by theme; a strip at the top tallies each group. Data comes from
// data/macro.json (series listed in the page's LAYOUT in gen_pages).
//
// Each signal:
//   src    series name, or a function (data) => [{date, value}] for derived signals
//   view   optional 'YoY' etc. to read the series as a change
//   scale  [min, max] of the gauge
//   marks  [[value, label], ...] threshold ticks
//   zones  [[upper bound, tone, verdict], ...]; a reading falls in the first zone it is below
//   site   true when the cut-offs are the site's reading of the series' history,
//          not thresholds the publisher defines (shown with *)

const INF = Infinity;
const YOY = (name) => (data) => {
  const s = data.series[name];
  return s ? buildModeSeries(s.obs, s, 'YoY').obs : null;
};

// Values of a and b on matching dates, combined with fn.
function combineOn(a, b, fn) {
  if (!a || !b) return null;
  const m = new Map(b.map(d => [d.date, d.value]));
  return a.filter(d => m.has(d.date)).map(d => ({ date: d.date, value: fn(d.value, m.get(d.date)) }));
}

// Rise (%) of each reading above its lowest point over the previous `window` readings.
function riseFromLow(obs, window) {
  const out = [];
  for (let i = window; i < obs.length; i++) {
    let lo = Infinity;
    for (let j = i - window; j < i; j++) lo = Math.min(lo, obs[j].value);
    out.push({ date: obs[i].date, value: (obs[i].value / lo - 1) * 100 });
  }
  return out;
}

// Average of the last n readings at each point.
function rollingMean(obs, n) {
  const out = [];
  for (let i = n - 1; i < obs.length; i++) {
    let sum = 0;
    for (let j = i - n + 1; j <= i; j++) sum += obs[j].value;
    out.push({ date: obs[i].date, value: sum / n });
  }
  return out;
}

// Misery index (unemployment + CPI YoY) on the dates both exist, with its long-run average.
function miseryIndex(unemployment, cpiYoY) {
  const obs = combineOn(unemployment, cpiYoY, (u, c) => u + c) || [];
  const avg = obs.reduce((a, d) => a + d.value, 0) / (obs.length || 1);
  return { obs, avg };
}

const obsOf = (data, name) => (data.series[name] ? data.series[name].obs : null);

const SIGNAL_GROUPS = [
  { id: 'growth', title: 'Growth', signals: [
    { src: 'ActivityIndex', name: 'Chicago Fed Activity', what: '85 monthly indicators in one number; 0 = trend growth (3-mo avg).',
      dec: 2, sign: true, scale: [-2, 1], marks: [[-0.7, 'Recession'], [0, 'Trend']],
      zones: [[-0.7, 'bad', 'Recession signal'], [-0.2, 'neutral', 'Below trend'], [0.2, 'neutral', 'At trend'], [INF, 'good', 'Above trend']] },
    { src: 'WeeklyIndex', name: 'Weekly Economic Index', weekly: true, what: 'Dallas Fed: 10 weekly series scaled to GDP growth.',
      dec: 2, unit: '%', scale: [-4, 6], marks: [[0, '0'], [2, '~2% trend']], site: true,
      zones: [[0, 'bad', 'Contracting'], [1.5, 'neutral', 'Below trend'], [3, 'neutral', 'Near trend'], [INF, 'good', 'Above trend']] },
    { src: 'Coincident', view: 'YoY', name: 'Philly Fed Coincident', what: 'Jobs, hours, unemployment and wages; 12-month change.',
      dec: 2, unit: '%', sign: true, scale: [-4, 6], marks: [[0, '0']], site: true,
      zones: [[0, 'bad', 'Shrinking'], [1.5, 'neutral', 'Modest growth'], [INF, 'good', 'Solid growth']] },
    { src: 'GDPNow', name: 'GDPNow', what: 'Atlanta Fed model estimate of this quarter\'s GDP growth.',
      dec: 1, unit: '%', scale: [-4, 8], marks: [[0, '0'], [2, '~2%']], site: true,
      zones: [[0, 'bad', 'Contracting'], [1.5, 'neutral', 'Below trend'], [3, 'neutral', 'Near trend'], [INF, 'good', 'Strong']] },
    { src: 'BBKGDP', name: 'Monthly GDP (BBK)', what: 'Monthly real GDP growth, annual rate, from ~500 series.',
      dec: 1, unit: '%', sign: true, scale: [-6, 8], marks: [[0, '0'], [2, '~2%']], site: true,
      zones: [[0, 'bad', 'Contracting'], [1.5, 'neutral', 'Below trend'], [3, 'neutral', 'Near trend'], [INF, 'good', 'Strong']] },
    { src: 'LeadingCLI', name: 'OECD Leading Indicator', what: 'Points to turning points 6–9 months ahead; 100 = trend.',
      dec: 1, scale: [96, 103], marks: [[100, 'Trend']],
      zones: [[99, 'bad', 'Well below trend'], [100, 'neutral', 'Below trend'], [INF, 'good', 'Above trend']] },
    { src: 'IndPro', view: 'YoY', name: 'Industrial Production', what: 'Factory, mine and utility output; 12-month change.',
      dec: 1, unit: '%', sign: true, scale: [-8, 8], marks: [[0, '0']], site: true,
      zones: [[0, 'bad', 'Contracting'], [2, 'neutral', 'Modest growth'], [INF, 'good', 'Solid growth']] },
    { src: 'CapUtil', name: 'Capacity Utilization', what: 'Share of industrial capacity in use.',
      dec: 1, unit: '%', scale: [65, 90], marks: [[79.5, 'Avg ~80']], site: true,
      zones: [[75, 'bad', 'Lots of slack'], [79.5, 'neutral', 'Below average'], [INF, 'good', 'Running hot']] },
    { src: 'CoreCapex', view: 'YoY', name: 'Core Capex Orders', what: 'Business equipment orders ex aircraft; 12-month change.',
      dec: 1, unit: '%', sign: true, scale: [-20, 20], marks: [[0, '0']], site: true,
      zones: [[0, 'bad', 'Orders falling'], [5, 'neutral', 'Modest growth'], [INF, 'good', 'Strong growth']] }
  ]},
  { id: 'recession', title: 'Recession warnings', signals: [
    { src: 'RecessionProb', name: 'Recession Probability', what: 'Chauvet–Piger model: odds the US is in recession now.',
      dec: 1, unit: '%', scale: [0, 100], marks: [[20, '20%'], [80, '80%']],
      zones: [[20, 'good', 'Low'], [80, 'neutral', 'Elevated'], [INF, 'bad', 'Recession likely']] },
    { src: 'SahmRule', name: 'Sahm Rule', what: 'Rise in 3-mo unemployment above its 12-month low.',
      dec: 2, unit: ' pp', scale: [-0.5, 1.5], marks: [[0.5, 'Trigger']],
      zones: [[0.3, 'good', 'Near the low'], [0.5, 'neutral', 'Rising'], [INF, 'bad', 'Triggered']] },
    { src: 'Spread', name: 'Yield Curve 10Y–2Y', what: 'Inversions preceded every recession since the late 1960s.',
      dec: 2, unit: '%', sign: true, scale: [-1.5, 3], marks: [[0, 'Inverted']],
      zones: [[0, 'bad', 'Inverted'], [0.5, 'neutral', 'Flat'], [INF, 'good', 'Normal']] },
    { src: 'Curve3M', name: 'Yield Curve 10Y–3M', what: 'The spread the NY Fed\'s recession model uses.',
      dec: 2, unit: '%', sign: true, scale: [-2, 4], marks: [[0, 'Inverted']],
      zones: [[0, 'bad', 'Inverted'], [0.5, 'neutral', 'Flat'], [INF, 'good', 'Normal']] },
    { src: d => { const o = obsOf(d, 'ClaimsAvg'); return o ? riseFromLow(o, 52) : null; }, chart: 'ClaimsAvg', weekly: true,
      name: 'Claims vs 1-Year Low', what: '4-week jobless claims, % above their 52-week low.',
      dec: 1, unit: '%', scale: [0, 60], marks: [[20, '20%']], site: true,
      zones: [[10, 'good', 'Near the low'], [20, 'neutral', 'Rising'], [INF, 'bad', 'Recession-like rise']] },
    { src: 'RealIncomeExT', view: 'YoY', name: 'Real Income ex Transfers', what: 'An NBER recession-dating input; 12-month change.',
      dec: 1, unit: '%', sign: true, scale: [-4, 6], marks: [[0, '0']], site: true,
      zones: [[0, 'bad', 'Falling'], [1.5, 'neutral', 'Weak growth'], [INF, 'good', 'Healthy growth']] },
    { src: 'AggHours', view: 'YoY', name: 'Aggregate Hours', what: 'Total private-sector hours; 12-month change.',
      dec: 1, unit: '%', sign: true, scale: [-4, 5], marks: [[0, '0']], site: true,
      zones: [[0, 'bad', 'Falling'], [1, 'neutral', 'Slow growth'], [INF, 'good', 'Growing']] },
    { src: 'TempHelp', view: 'YoY', name: 'Temp Help Jobs', what: 'Temps are cut first; a classic early warning. 12-mo change.',
      dec: 1, unit: '%', sign: true, scale: [-20, 15], marks: [[0, '0']], site: true,
      zones: [[-5, 'bad', 'Shrinking fast'], [0, 'neutral', 'Shrinking'], [INF, 'good', 'Growing']] },
    { src: 'Permits', view: 'YoY', name: 'Building Permits', what: 'Leading housing indicator; 12-month change.',
      dec: 1, unit: '%', sign: true, scale: [-30, 30], marks: [[0, '0']], site: true,
      zones: [[-10, 'bad', 'Falling sharply'], [0, 'neutral', 'Down'], [INF, 'good', 'Rising']] }
  ]},
  { id: 'labor', title: 'Labor market', signals: [
    { src: 'LaborConditions', name: 'KC Fed Labor Conditions', what: '24 labor indicators; 0 = long-run average.',
      dec: 2, sign: true, scale: [-3, 2], marks: [[0, 'Avg']],
      zones: [[-1, 'bad', 'Weak'], [0, 'neutral', 'Below average'], [INF, 'good', 'Above average']] },
    { src: 'LaborMomentum', name: 'KC Fed Labor Momentum', what: 'Whether those 24 indicators are improving.',
      dec: 2, sign: true, scale: [-2, 2], marks: [[0, '0']],
      zones: [[-0.5, 'bad', 'Deteriorating'], [0, 'neutral', 'Softening'], [INF, 'good', 'Improving']] },
    { src: d => combineOn(obsOf(d, 'JOLTS'), obsOf(d, 'Unemployed'), (j, u) => j / u), chart: 'JOLTS',
      name: 'Openings per Unemployed', what: 'Job openings for each unemployed person.',
      dec: 2, scale: [0, 2.2], marks: [[1, '1.0']], site: true,
      zones: [[0.8, 'bad', 'Slack'], [1.2, 'neutral', 'Balanced'], [INF, 'good', 'Tight']] },
    { src: 'QuitRate', name: 'Quits Rate', what: 'Share quitting each month: worker confidence.',
      dec: 1, unit: '%', scale: [1, 3.2], marks: [[2.3, '2019']], site: true,
      zones: [[1.8, 'bad', 'Workers staying put'], [2.3, 'neutral', 'Below normal'], [INF, 'good', 'Confident']] },
    { src: 'HiresRate', name: 'Hires Rate', what: 'New hires as a share of employment.',
      dec: 1, unit: '%', scale: [2.5, 5], marks: [[3.8, '2019']], site: true,
      zones: [[3.3, 'bad', 'Hiring frozen'], [3.8, 'neutral', 'Slow hiring'], [INF, 'good', 'Healthy hiring']] },
    { src: 'LayoffRate', name: 'Layoffs Rate', what: 'Layoffs and discharges as a share of employment.',
      dec: 1, unit: '%', scale: [0.5, 2.5], marks: [[1.2, '2019']], site: true,
      zones: [[1.2, 'good', 'Low layoffs'], [1.5, 'neutral', 'Normal'], [INF, 'bad', 'Elevated']] },
    { src: 'PrimeEPOP', name: 'Prime-Age Employment', what: 'Share of 25–54-year-olds with a job.',
      dec: 1, unit: '%', scale: [70, 84], marks: [[80, '80%']], site: true,
      zones: [[77, 'bad', 'Weak'], [80, 'neutral', 'Solid'], [INF, 'good', 'Very strong']] },
    { src: 'LongTermUnemp', name: 'Long-Term Unemployed', what: 'Share of the unemployed jobless 27+ weeks.',
      dec: 1, unit: '%', scale: [10, 50], marks: [[21, '2019']], site: true,
      zones: [[21, 'good', 'Low'], [30, 'neutral', 'Elevated'], [INF, 'bad', 'High']] },
    { src: d => { const s = d.series.Payrolls; return s ? rollingMean(buildModeSeries(s.obs, s, 'MoM').obs, 3) : null; },
      chart: 'Payrolls', chartView: 'MoM', name: 'Payrolls, 3-Month Avg', what: 'Average monthly job gain, smoothing the noise.',
      dec: 0, unit: 'K', sign: true, scale: [-300, 500], marks: [[100, 'Break-even ~100K']], site: true,
      zones: [[0, 'bad', 'Losing jobs'], [100, 'neutral', 'Below break-even'], [INF, 'good', 'Solid hiring']] }
  ]},
  { id: 'inflation', title: 'Inflation', signals: [
    { src: 'MedianCPI', name: 'Median CPI', what: 'Cleveland Fed: the middle price change; 12-month.',
      dec: 2, unit: '%', scale: [0, 8], marks: [[2, '2%']], site: true,
      zones: [[1, 'neutral', 'Too low'], [2.5, 'good', 'Near 2%'], [3.5, 'neutral', 'Above target'], [INF, 'bad', 'High']] },
    { src: 'StickyCPI', name: 'Sticky-Price CPI', what: 'Atlanta Fed: slow-changing core prices; 12-month.',
      dec: 2, unit: '%', scale: [0, 8], marks: [[2, '2%']], site: true,
      zones: [[1, 'neutral', 'Too low'], [2.5, 'good', 'Near 2%'], [3.5, 'neutral', 'Above target'], [INF, 'bad', 'High']] },
    { src: 'TrimmedPCE', name: 'Trimmed-Mean PCE', what: 'Dallas Fed: PCE without the extremes; 12-month.',
      dec: 2, unit: '%', scale: [0, 8], marks: [[2, '2%']], site: true,
      zones: [[1, 'neutral', 'Too low'], [2.5, 'good', 'Near 2%'], [3.5, 'neutral', 'Above target'], [INF, 'bad', 'High']] },
    { src: d => combineOn(YOY('AHE')(d), YOY('CPI')(d), (w, p) => w - p), chart: 'AHE', chartView: 'YoY',
      name: 'Real Wage Growth', what: 'Hourly earnings growth minus CPI inflation.',
      dec: 2, unit: ' pp', sign: true, scale: [-6, 4], marks: [[0, '0']], site: true,
      zones: [[0, 'bad', 'Real pay falling'], [1, 'neutral', 'Barely rising'], [INF, 'good', 'Real pay rising']] },
    { src: 'WageTracker', name: 'Atlanta Fed Wage Tracker', what: 'Median pay growth for the same workers.',
      dec: 1, unit: '%', scale: [0, 8], marks: [[3.5, '~3.5%']], site: true,
      zones: [[2.5, 'bad', 'Weak'], [4.5, 'neutral', 'Moderate'], [INF, 'bad', 'Hot']] },
    { src: 'InflExp1Y', name: '1-Yr Expected Inflation', what: 'Cleveland Fed model of bonds, surveys and data.',
      dec: 2, unit: '%', scale: [0, 6], marks: [[2, '2%']], site: true,
      zones: [[1, 'neutral', 'Low'], [2.5, 'good', 'Anchored'], [3.5, 'neutral', 'Elevated'], [INF, 'bad', 'High']] },
    { src: 'InflExp10Y', name: '10-Yr Expected Inflation', what: 'Cleveland Fed long-run expectations.',
      dec: 2, unit: '%', scale: [1, 4], marks: [[2, '2%']], site: true,
      zones: [[1.5, 'neutral', 'Low'], [2.5, 'good', 'Anchored'], [3, 'neutral', 'Drifting up'], [INF, 'bad', 'Unanchored']] },
    { src: 'Fwd5y5y', name: '5y5y Forward Inflation', what: 'Bond market\'s inflation view 5–10 years out (CPI basis).',
      dec: 2, unit: '%', scale: [1, 4], marks: [[2.3, '≈2% PCE']], site: true,
      zones: [[1.8, 'neutral', 'Low'], [2.6, 'good', 'Anchored'], [3, 'neutral', 'Drifting up'], [INF, 'bad', 'Unanchored']] },
    { src: 'MichExp', name: 'Consumer Expectations', what: 'Michigan survey: households\' 1-year inflation view.',
      dec: 1, unit: '%', scale: [0, 8], marks: [[2, '2%']], site: true,
      zones: [[3, 'good', 'Normal'], [4, 'neutral', 'Elevated'], [INF, 'bad', 'High']] }
  ]},
  { id: 'consumers', title: 'Consumers', signals: [
    { src: 'Sentiment', name: 'Consumer Sentiment', what: 'University of Michigan survey of household mood.',
      dec: 1, scale: [40, 110], marks: [[85, 'Avg ~85']], site: true,
      zones: [[60, 'bad', 'Gloomy'], [80, 'neutral', 'Below average'], [INF, 'good', 'Upbeat']] },
    { src: 'RealPCE', view: 'YoY', name: 'Real Spending', what: 'Inflation-adjusted spending; 12-month change.',
      dec: 1, unit: '%', sign: true, scale: [-4, 6], marks: [[0, '0']], site: true,
      zones: [[0, 'bad', 'Falling'], [1.5, 'neutral', 'Slow'], [INF, 'good', 'Healthy']] },
    { src: 'RealRetail', view: 'YoY', name: 'Real Retail Sales', what: 'Store and restaurant sales after inflation.',
      dec: 1, unit: '%', sign: true, scale: [-8, 10], marks: [[0, '0']], site: true,
      zones: [[0, 'bad', 'Falling'], [1.5, 'neutral', 'Slow'], [INF, 'good', 'Healthy']] },
    { src: 'SavingRate', name: 'Personal Saving Rate', what: 'Share of after-tax income not spent.',
      dec: 1, unit: '%', scale: [0, 12], marks: [[6.5, '2010s']], site: true,
      zones: [[3, 'bad', 'Thin cushion'], [5, 'neutral', 'Low'], [INF, 'good', 'Healthy']] },
    { src: 'CCDelinquency', name: 'Card Delinquency', what: 'Bank card balances 30+ days past due.',
      dec: 2, unit: '%', scale: [1, 7], marks: [[2.5, '2010s']], site: true,
      zones: [[2.5, 'good', 'Low'], [3.5, 'neutral', 'Rising'], [INF, 'bad', 'High']] },
    { src: 'DebtService', name: 'Debt Payments / Income', what: 'Household debt payments as a share of income.',
      dec: 1, unit: '%', scale: [8, 16], marks: [[10, '10%']], site: true,
      zones: [[10.5, 'good', 'Light burden'], [12.5, 'neutral', 'Moderate'], [INF, 'bad', 'Heavy']] },
    { src: 'ConsumerCredit', view: 'YoY', name: 'Consumer Credit', what: 'Card, auto and student debt; 12-month change.',
      dec: 1, unit: '%', sign: true, scale: [-5, 15], marks: [[0, '0']], site: true,
      zones: [[0, 'bad', 'Contracting'], [3, 'neutral', 'Slow growth'], [8, 'good', 'Healthy growth'], [INF, 'neutral', 'Very fast']] }
  ]},
  { id: 'housing', title: 'Housing', signals: [
    { src: 'Mortgage30', name: '30-Yr Mortgage Rate', what: 'Freddie Mac weekly average.', weekly: true,
      dec: 2, unit: '%', scale: [2, 9], marks: [[5, '5%']], site: true,
      zones: [[5, 'good', 'Affordable'], [6.5, 'neutral', 'Expensive'], [INF, 'bad', 'Very expensive']] },
    { src: 'MonthsSupply', name: 'New-Home Supply', what: 'Months to sell the new-home inventory.',
      dec: 1, unit: ' mo', scale: [3, 12], marks: [[6, 'Balanced']], site: true,
      zones: [[4, 'neutral', 'Tight'], [7, 'good', 'Balanced'], [INF, 'bad', 'Glut']] },
    { src: 'MortgageDelinq', name: 'Mortgage Delinquency', what: 'Home loans 30+ days past due, banks.',
      dec: 2, unit: '%', scale: [0, 12], marks: [[2.5, '2.5%']], site: true,
      zones: [[2.5, 'good', 'Low'], [5, 'neutral', 'Elevated'], [INF, 'bad', 'High']] }
  ]},
  { id: 'stress', title: 'Financial stress', signals: [
    { src: 'StressIndex', name: 'St. Louis Fed Stress', what: '18 market measures; 0 = average stress.', weekly: true,
      dec: 2, sign: true, scale: [-2, 4], marks: [[0, 'Avg']],
      zones: [[0, 'good', 'Below average'], [2, 'neutral', 'Above average'], [INF, 'bad', 'High stress']] },
    { src: 'KCFSI', name: 'KC Fed Stress Index', what: '11 financial variables; 0 = average.',
      dec: 2, sign: true, scale: [-1.5, 4], marks: [[0, 'Avg']],
      zones: [[0, 'good', 'Below average'], [2, 'neutral', 'Above average'], [INF, 'bad', 'High stress']] },
    { src: 'FinConditions', name: 'Chicago Fed NFCI', what: '105 measures; negative = looser than average.', weekly: true,
      dec: 2, sign: true, scale: [-1.2, 1.5], marks: [[0, 'Avg']],
      zones: [[0, 'good', 'Loose'], [0.5, 'neutral', 'Tight'], [INF, 'bad', 'Stressed']] },
    { src: 'ANFCI', name: 'Adjusted NFCI', what: 'NFCI net of the economy\'s state.', weekly: true,
      dec: 2, sign: true, scale: [-1.2, 1.5], marks: [[0, 'Avg']],
      zones: [[0, 'good', 'Loose'], [0.5, 'neutral', 'Tight'], [INF, 'bad', 'Stressed']] },
    { src: 'CreditSpread', name: 'Baa Credit Spread', what: 'Corporate bond yield over the 10-year Treasury.',
      dec: 2, unit: '%', scale: [1, 6], marks: [[2.5, '2.5']], site: true,
      zones: [[2, 'good', 'Easy credit'], [3, 'neutral', 'Normal'], [INF, 'bad', 'Credit stress']] },
    { src: 'CPSpread', name: 'Commercial Paper', what: 'Short-term corporate funding cost over fed funds.',
      dec: 2, unit: '%', sign: true, scale: [-1, 2], marks: [[0, '0']], site: true,
      zones: [[0.3, 'good', 'Calm funding'], [0.75, 'neutral', 'Some strain'], [INF, 'bad', 'Funding stress']] },
    { src: 'VIX', name: 'VIX', what: 'Expected 30-day stock market volatility.',
      dec: 1, scale: [8, 60], marks: [[20, 'Avg ~20']], site: true,
      zones: [[15, 'good', 'Calm'], [25, 'neutral', 'Nervous'], [INF, 'bad', 'Fear']] },
    { src: 'LoanStandards', name: 'Bank Loan Standards', what: 'Net % of banks tightening business loans.',
      dec: 1, unit: '%', sign: true, scale: [-40, 80], marks: [[0, 'No change']],
      zones: [[0, 'good', 'Easing'], [20, 'neutral', 'Tightening'], [INF, 'bad', 'Tightening sharply']] }
  ]},
  { id: 'rates', title: 'Rates & money', signals: [
    { src: d => combineOn(obsOf(d, 'FedFunds'), YOY('CorePCE')(d), (f, p) => f - p), chart: 'FedFunds',
      name: 'Real Fed Funds Rate', what: 'Policy rate minus core PCE inflation.',
      dec: 2, unit: '%', sign: true, scale: [-6, 5], marks: [[0.75, '~Neutral']], site: true,
      zones: [[0, 'neutral', 'Easy policy'], [1.5, 'neutral', 'Near neutral'], [INF, 'neutral', 'Restrictive']] },
    { src: 'RealYield10Y', name: '10-Yr Real Yield', what: 'TIPS yield: borrowing cost after inflation.',
      dec: 2, unit: '%', sign: true, scale: [-1.5, 3.5], marks: [[0, '0']], site: true,
      zones: [[0, 'neutral', 'Negative'], [2, 'neutral', 'Normal'], [INF, 'bad', 'High: tight']] },
    { src: 'TermPremium', name: '10-Yr Term Premium', what: 'Extra yield for holding long bonds (Kim–Wright).',
      dec: 2, unit: '%', sign: true, scale: [-1.5, 3], marks: [[0, '0']], site: true,
      zones: [[0, 'neutral', 'Negative'], [1, 'neutral', 'Positive'], [INF, 'bad', 'High']] },
    { src: 'RealM2', view: 'YoY', name: 'Real Money Supply', what: 'M2 after inflation; 12-month change.',
      dec: 1, unit: '%', sign: true, scale: [-5, 15], marks: [[0, '0']], site: true,
      zones: [[0, 'neutral', 'Shrinking'], [INF, 'neutral', 'Growing']] },
    { src: 'BankCredit', view: 'YoY', name: 'Bank Credit', what: 'Loans and securities at banks; 12-month change.',
      dec: 1, unit: '%', sign: true, scale: [-5, 15], marks: [[0, '0']], site: true,
      zones: [[0, 'bad', 'Shrinking'], [3, 'neutral', 'Slow'], [INF, 'good', 'Expanding']] }
  ]},
  { id: 'uncertainty', title: 'Uncertainty', signals: [
    { src: 'PolicyUncertainty', name: 'Policy Uncertainty', what: 'News mentions of policy uncertainty; 100 = average.',
      dec: 0, scale: [0, 400], marks: [[100, 'Avg']],
      zones: [[100, 'good', 'Below average'], [150, 'neutral', 'Above average'], [INF, 'bad', 'High']] },
    { src: 'EquityVol', name: 'Equity Volatility Tracker', what: 'Newspaper coverage of stock market volatility.',
      dec: 1, scale: [0, 80], marks: [[20, '~Avg']], site: true,
      zones: [[20, 'good', 'Calm'], [30, 'neutral', 'Elevated'], [INF, 'bad', 'High']] },
    { misery: true, name: 'Misery Index', what: 'Unemployment rate plus CPI inflation.', chart: null,
      dec: 1, scale: [0, 22], site: true }
  ]}
];

function sigEscape(text) {
  return String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function sigFormat(v, s) {
  const n = Math.abs(v).toFixed(s.dec != null ? s.dec : s.decimals);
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

// The readings for a signal (derived signals compute them).
function signalObs(data, s) {
  if (s.misery) {
    const c = data.series.CPI;
    if (!obsOf(data, 'Unemployment') || !c) return null;
    const m = miseryIndex(obsOf(data, 'Unemployment'), buildModeSeries(c.obs, c, 'YoY').obs);
    s.marks = [[m.avg, 'Avg ' + m.avg.toFixed(1)]];
    s.zones = [[m.avg - 1, 'good', 'Below average'], [m.avg + 1, 'neutral', 'About average'], [INF, 'bad', 'Above average']];
    return m.obs;
  }
  if (typeof s.src === 'function') return s.src(data);
  const cfg = data.series[s.src];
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
  const marks = s.marks || [];
  const ticks = marks.map(([t]) => '<span class="gtick" style="left:' + gaugePos(s.scale, t).toFixed(2) + '%"></span>').join('');
  const labels = marks.map(([t, l]) => '<span class="glabel" style="left:' + gaugePos(s.scale, t).toFixed(2) + '%">' + sigEscape(l) + '</span>').join('');
  const off = v < s.scale[0] || v > s.scale[1] ? ' off' : '';
  return '<div class="gauge" aria-hidden="true"><div class="gtrack">' + zones + ticks +
    '<span class="gdot' + off + '" style="left:' + gaugePos(s.scale, v).toFixed(2) + '%"></span></div>' +
    '<div class="glabels">' + labels + '</div></div>';
}

function signalDate(date, weekly) {
  return weekly
    ? new Date(date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    : formatObsDate(date, 'short');
}

// One compact card. Returns { tone, html }.
function signalCard(data, s) {
  const obs = signalObs(data, s);
  if (!obs || !obs.length) {
    return { tone: null, html: '<div class="sg sg-missing"><span class="sg-name">' + sigEscape(s.name) +
      '</span><span class="sg-what">Data unavailable.</span></div>' };
  }
  const latest = obs[obs.length - 1];
  const verdict = signalVerdict(s.zones, latest.value);
  const chartName = s.chart !== undefined ? s.chart : s.src;
  const cfg = typeof chartName === 'string' ? data.series[chartName] : null;
  const tag = cfg ? 'a' : 'div';
  const href = cfg ? ' href="chart.html?series=' + encodeURIComponent(chartName) + '&view=' + (s.chartView || s.view || 'Level') +
    '" target="_blank" rel="noopener"' : '';
  const title = (cfg ? cfg.label + ' · FRED ' + cfg.id : 'Calculated from FRED data') +
    (s.site ? ' · * cut-offs are the site\'s, from the series\' history' : ' · cut-offs from the publisher');
  return { tone: verdict.tone, text: verdict.text, html:
    '<' + tag + ' class="sg"' + href + ' title="' + sigEscape(title) + '">' +
      '<span class="sg-top"><span class="sg-name">' + sigEscape(s.name) + '</span>' +
      '<span class="sg-val">' + sigFormat(latest.value, s) + '</span></span>' +
      '<span class="sg-what">' + sigEscape(s.what) + '</span>' +
      gaugeHtml(s, latest.value) +
      '<span class="sg-bot"><span class="sg-verdict t-' + verdict.tone + '">' + sigEscape(verdict.text) +
      (s.site ? '<sup>*</sup>' : '') + '</span>' +
      '<span class="sg-date">' + signalDate(latest.date, s.weekly) + '</span></span>' +
    '</' + tag + '>' };
}

// Overall read of a group from its tones: share good minus share bad.
function groupMood(tones) {
  const known = tones.filter(Boolean);
  if (!known.length) return { tone: 'neutral', text: 'No data' };
  const score = (known.filter(t => t === 'good').length - known.filter(t => t === 'bad').length) / known.length;
  return score > 0.3 ? { tone: 'good', text: 'Mostly positive' }
       : score < -0.3 ? { tone: 'bad', text: 'Mostly negative' }
       : { tone: 'neutral', text: 'Mixed' };
}

function renderSignals(data) {
  const strip = [], body = [];
  SIGNAL_GROUPS.forEach(g => {
    const cards = g.signals.map(s => signalCard(data, s));
    const tones = cards.map(c => c.tone);
    const mood = groupMood(tones);
    const count = t => tones.filter(x => x === t).length;
    strip.push('<a class="sig-q" href="#sig-' + g.id + '"><span class="sig-q-label">' + sigEscape(g.title) + '</span>' +
      '<span class="sig-q-answer t-' + mood.tone + '">' + mood.text + '</span>' +
      '<span class="sig-q-count"><span class="t-good">' + count('good') + ' ●</span>' +
      '<span class="t-neutral">' + count('neutral') + ' ●</span>' +
      '<span class="t-bad">' + count('bad') + ' ●</span></span></a>');
    body.push('<section class="section sg-section" id="sig-' + g.id + '"><h2 class="group-title">' + sigEscape(g.title) +
      ' <span class="sg-count">' + g.signals.length + '</span></h2>' +
      '<div class="sg-grid">' + cards.map(c => c.html).join('') + '</div></section>');
  });
  document.getElementById('sigStrip').innerHTML = strip.join('');
  document.getElementById('signals').innerHTML = body.join('') +
    '<p class="sg-footnote"><sup>*</sup> Cut-offs are the site\'s reading of each series\' history; all others are the ' +
    'publisher\'s own thresholds. Hover a card for its source; click to open its full history.</p>';
  fitGaugeLabels();
}

// Hide any gauge label that would run into the one before it (narrow cards).
function fitGaugeLabels() {
  document.querySelectorAll('.glabels').forEach(row => {
    let lastRight = -Infinity;
    row.querySelectorAll('.glabel').forEach(l => {
      l.style.visibility = '';
      const r = l.getBoundingClientRect();
      if (r.left < lastRight + 4) l.style.visibility = 'hidden';
      else lastRight = r.right;
    });
  });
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
  let t; window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(fitGaugeLabels, 100); });
  loadSignals();
});
