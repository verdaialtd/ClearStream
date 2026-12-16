/* Reference data and demonstration records for prototype v0.2.
   All operators, licences, coordinates, limits and records are fictional demonstration values. */
'use strict';
var DAY = 86400000;
var CONFIG = {
  version: '0.2.1',
  storageKey: 'ecm-zambia-v021',
  sessionMinutes: 30,
  lockMinutes: 15,
  maxFailed: 5,
  demoPassword: 'Demo!2026x',
  maxFileBytes: 2000000,
  tickMs: 3000,
  warnFactor: 1.5,
  dueDays: { 'Early warning': 2, 'Limit breach': 7, 'Incident': 7 },
  showRegulatorLogo: false,
  apiBase: ''   /* empty keeps the browser only demonstration. Set to the backend address, for example https://ecm.example.zm, to sign in against the server */
};

var OPERATORS = [
  { id: 'a', name: 'Demo Mine A', company: 'Demo Copper Mines A Ltd', town: 'Chingola', x: 0.46, y: 0.52, stress: 0.15,
    lat: -12.53, lon: 27.85, river: 'Kafue River catchment (demonstration)',
    licence: { no: 'DEMO-LIC-A-001', type: 'Effluent discharge licence (demonstration)', issued: -700, expiry: 400,
      conditions: ['Monitor pH, conductivity and turbidity continuously at the final effluent outlet', 'Submit a monthly monitoring report by the 10th of the following month', 'Sample heavy metals at the outlet and downstream point every 30 days', 'Report any spill or seepage within 24 hours'] } },
  { id: 'b', name: 'Demo Mine B', company: 'Demo Copper Mines B Ltd', town: 'Kitwe', x: 0.66, y: 0.74, stress: 0.30,
    lat: -12.80, lon: 28.21, river: 'Kafue River catchment (demonstration)',
    licence: { no: 'DEMO-LIC-B-002', type: 'Effluent discharge licence (demonstration)', issued: -500, expiry: 220,
      conditions: ['Monitor pH, conductivity and turbidity continuously at the final effluent outlet', 'Submit a monthly monitoring report by the 10th of the following month', 'Maintain tailings dam freeboard of at least 1.0 m', 'Report any spill or seepage within 24 hours'] } },
  { id: 'c', name: 'Demo Mine C', company: 'Demo Cobalt and Copper C Ltd', town: 'Mufulira', x: 0.82, y: 0.38, stress: 0.60,
    lat: -12.55, lon: 28.24, river: 'Kafue River catchment (demonstration)',
    licence: { no: 'DEMO-LIC-C-003', type: 'Effluent discharge licence (demonstration)', issued: -1050, expiry: 45,
      conditions: ['Monitor pH, conductivity and turbidity continuously at the final effluent outlet', 'Submit a quarterly monitoring report', 'Sample heavy metals at the outlet and downstream point every 30 days', 'Maintain tailings dam freeboard of at least 1.0 m'] } },
  { id: 'd', name: 'Demo Mine D', company: 'Demo North-Western Copper D Ltd', town: 'Solwezi', x: 0.14, y: 0.24, stress: 0.05,
    lat: -12.17, lon: 26.39, river: 'Solwezi River catchment (demonstration)',
    licence: { no: 'DEMO-LIC-D-004', type: 'Effluent discharge licence (demonstration)', issued: -300, expiry: 760,
      conditions: ['Monitor pH, conductivity and turbidity continuously at the final effluent outlet', 'Submit a monthly monitoring report by the 10th of the following month', 'Sample heavy metals at the outlet every 30 days'] } }
];

var POINTS = [
  { id: 'dam', code: 'TSF-01', name: 'Tailings dam decant', type: 'Tailings dam', live: ['ph', 'free'], dLat: 0.004, dLon: -0.006 },
  { id: 'out', code: 'FEO-01', name: 'Final effluent outlet', type: 'Discharge outlet', live: ['ph', 'ec', 'turb'], dLat: 0.000, dLon: 0.004, baseline: 600 },
  { id: 'str', code: 'DSS-01', name: 'Downstream stream', type: 'Receiving stream', live: ['ph', 'ec', 'turb'], dLat: -0.009, dLon: 0.011, baseline: 300 }
];

/* kind: live = continuous probe reading, lab = laboratory result */
var DEFAULT_PARAMS = [
  { id: 'ph',   label: 'pH',                      unit: '',      min: 6.0,  max: 9.0,  dec: 2, kind: 'live', group: 'Physical' },
  { id: 'ec',   label: 'Electrical conductivity', unit: 'µS/cm', min: null, max: 1500, dec: 0, kind: 'live', group: 'Physical' },
  { id: 'turb', label: 'Turbidity',               unit: 'NTU',   min: null, max: 50,   dec: 0, kind: 'live', group: 'Physical' },
  { id: 'free', label: 'Dam freeboard',           unit: 'm',     min: 1.0,  max: null, dec: 2, kind: 'live', group: 'Physical' },
  { id: 'cu',   label: 'Copper',                  unit: 'mg/L',  min: null, max: 1.0,  dec: 3, kind: 'lab', group: 'Heavy metal' },
  { id: 'co',   label: 'Cobalt',                  unit: 'mg/L',  min: null, max: 1.0,  dec: 3, kind: 'lab', group: 'Heavy metal' },
  { id: 'mn',   label: 'Manganese',               unit: 'mg/L',  min: null, max: 1.0,  dec: 3, kind: 'lab', group: 'Heavy metal' },
  { id: 'zn',   label: 'Zinc',                    unit: 'mg/L',  min: null, max: 5.0,  dec: 3, kind: 'lab', group: 'Heavy metal' },
  { id: 'fe',   label: 'Iron',                    unit: 'mg/L',  min: null, max: 2.0,  dec: 3, kind: 'lab', group: 'Heavy metal' },
  { id: 'pb',   label: 'Lead',                    unit: 'mg/L',  min: null, max: 0.5,  dec: 3, kind: 'lab', group: 'Heavy metal' },
  { id: 'cd',   label: 'Cadmium',                 unit: 'mg/L',  min: null, max: 0.05, dec: 3, kind: 'lab', group: 'Heavy metal' },
  { id: 'as',   label: 'Arsenic',                 unit: 'mg/L',  min: null, max: 0.05, dec: 3, kind: 'lab', group: 'Heavy metal' },
  { id: 'so4',  label: 'Sulphate',                unit: 'mg/L',  min: null, max: 1000, dec: 0, kind: 'lab', group: 'Other' },
  { id: 'tss',  label: 'Total suspended solids',  unit: 'mg/L',  min: null, max: 100,  dec: 0, kind: 'lab', group: 'Other' }
];

/* Simulator settings for live parameters */
var SIM = {
  ph:   { base: 7.5, sd: 0.10, span: 0.9 },
  ec:   { base: null, sd: 25, span: 600 },
  turb: { base: 18, sd: 3, span: 30 },
  free: { base: 2.0, sd: 0.04, span: 0.6 }
};

var DEMO_ACCOUNTS = [
  { email: 'admin@demo.local', name: 'Demo ZEMA administrator', position: 'Senior Inspector', staff: 'DEMO-ADM', role: 'inspector', admin: true },
  { email: 'inspector@demo.local', name: 'Demo inspector', position: 'Inspector', staff: 'DEMO-001', role: 'inspector' },
  { email: 'operator.c@demo.local', name: 'Demo operator officer', position: 'Environmental Officer', role: 'operator', op: 'c', org: 'Demo Cobalt and Copper C Ltd' },
  { email: 'operator.a@demo.local', name: 'Demo operator, Mine A', position: 'Environmental Officer', role: 'operator', op: 'a', org: 'Demo Copper Mines A Ltd' }
];

var DOC_TYPES = {
  operator: ['Monthly monitoring report', 'Quarterly monitoring report', 'Annual environmental report', 'Incident investigation report', 'Laboratory certificate', 'Other'],
  inspector: ['Inspection report', 'Audit report', 'Compliance letter', 'Other']
};
var INCIDENT_TYPES = ['Effluent spill', 'Tailings seepage', 'Tailings dam overtopping', 'Pipeline burst', 'Probe or equipment failure', 'Other'];
var PARAM_GROUPS = ['Heavy metal', 'Physical', 'Nutrient', 'Organic', 'Microbiological', 'Other'];

function buildSeed(now) {
  var d = function (days, h) { return now + days * DAY + (h || 0) * 3600000; };
  var s = {
    v: 3, seq: 1, created: now, accounts: [],
    profiles: {},
    params: JSON.parse(JSON.stringify(DEFAULT_PARAMS)),
    results: [], items: [], bin: [], docs: [], inspections: [], incidents: [], complaints: [], log: [], schedule: []
  };
  OPERATORS.forEach(function (op, i) {
    ['out', 'str', 'dam'].forEach(function (pt, k) {
      if (pt === 'dam' && op.id === 'd') { return; }
      s.schedule.push({ op: op.id, point: pt, freq: pt === 'dam' ? 90 : 30, last: d(-(8 + ((i * 11 + k * 17) % 40))) });
    });
  });
  s.sampleIds = {};
  return s;
}

/* Demonstration records added after the store is created, so they get references through the normal functions */
function seedRecords(api, now) {
  var d = function (days, h) { return now + days * DAY + (h || 0) * 3600000; };
  var opUser = { role: 'operator', name: 'Demo operator officer', position: 'Environmental Officer' };
  var insUser = { role: 'inspector', name: 'Demo inspector', position: 'Inspector', staff: 'DEMO-001' };
  api.addResult({ op: 'c', point: 'out', lab: 'Demo Analytical Laboratory', accr: 'Accredited', sampleId: 'C-FEO-1021', sampled: d(-16), analysed: d(-12), method: 'ICP-OES (demonstration)', values: { cu: 1.42, co: 0.61, mn: 0.38, zn: 0.9, fe: 1.1, so4: 820, tss: 64 } }, opUser, d(-11), true);
  api.addResult({ op: 'a', point: 'str', lab: 'Demo Analytical Laboratory', accr: 'Accredited', sampleId: 'A-DSS-0987', sampled: d(-20), analysed: d(-17), method: 'ICP-OES (demonstration)', values: { cu: 0.21, co: 0.05, mn: 0.12, zn: 0.3, fe: 0.6, so4: 310, tss: 22 } }, opUser, d(-16), true);
  api.addResult({ mode: 'Field', op: 'b', point: 'out', instrument: 'Multiparameter meter MP-02 (demonstration)', calib: d(-30), sampleId: 'B-FS-0412', sampled: d(-6), method: 'Handheld probe', values: { ph: 7.4, ec: 910, turb: 18 } }, opUser, d(-6), true);
  api.addResult({ mode: 'Field', byRole: 'inspector', op: 'c', point: 'out', instrument: 'ZEMA meter Z-07 (demonstration)', calib: d(-14), sampleId: 'ZEMA-FS-0031', sampled: d(-10), method: 'Handheld probe, spot check during inspection', values: { ph: 5.6, ec: 1640, turb: 42 } }, insUser, d(-10), true);
  api.addDoc({ op: 'a', role: 'operator', title: 'Monthly monitoring report, October 2026', type: 'Monthly monitoring report', period: 'October 2026', notes: 'All parameters within limits except two short turbidity events.' }, opUser, d(-15), true);
  api.addDoc({ op: 'c', role: 'operator', title: 'Quarterly monitoring report, July to September 2026', type: 'Quarterly monitoring report', period: 'July to September 2026', notes: '' }, opUser, d(-30), true);
  api.addInspection({ op: 'c', date: d(-10), findings: 'Seepage observed at the toe of the tailings dam on the eastern wall. Outlet probe housing damaged. Copper above the licence limit in the latest laboratory result.', suggestions: ['Repair the outlet probe housing and recalibrate the probes', 'Install a seepage collection sump at the eastern toe and report the design'], dueDays: 7 }, insUser, d(-10), true);
  api.addNotice({ op: 'c', type: 'Compliance notice', text: 'Submit a corrective action plan for copper exceedances at the final effluent outlet.', deadline: d(-2) }, insUser, d(-9), true);
  api.addIncident({ op: 'b', point: 'dam', kind: 'Tailings seepage', occurred: d(-3, -5), desc: 'Minor seepage found at the north wall drain during the morning inspection.', immediate: 'Seepage contained with sandbags and pumped back to the dam.' }, opUser, d(-3), true);
  api.addComplaint({ name: 'Community member (demonstration)', contact: '', op: 'c', location: 'Footbridge downstream of Demo Mine C', desc: 'Stream water turned blue-green and cloudy after rain yesterday.' }, d(-1), true);
}
