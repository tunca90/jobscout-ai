import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// Offline regression checks: execute selected, inspected local workflow snippets
// against synthetic input. Do not run these tests against untrusted workflow files.
const load = name => JSON.parse(readFileSync(new URL(`../workflows/${name}.json`, import.meta.url), 'utf8'));
const main = load('jobscout-ai');
const sandbox = load('evaluation-sandbox');
const errors = load('error-handler');
const node = (workflow, name) => {
  const found = workflow.nodes.find(n => n.name === name);
  assert.ok(found, `Missing node: ${name}`);
  return found;
};
const plain = v => JSON.parse(JSON.stringify(v));
const runExpr = (s, ctx) => {
  assert.match(s, /^=\{\{/);
  assert.match(s, /\}\}\s*$/);
  return runInNewContext(`(${s.replace(/^=\{\{\s*/, '').replace(/\s*\}\}\s*$/, '')})`, ctx, { timeout: 1000 });
};
const runCode = (name, ctx) => runInNewContext(`(() => {\n${node(main, name).parameters.jsCode}\n})()`, ctx, { timeout: 1000 });
const tests = [];
const check = (name, fn) => { fn(); tests.push(name); console.log(`PASS ${name}`); };

check('Portable JSON, disconnected credentials, inactive exports, intact graph references', () => {
  for (const w of [main, sandbox, errors]) {
    assert.equal(w.active, false);
    assert.ok(!w.id && !w.versionId && !w.meta);
    assert.ok(!w.settings.errorWorkflow);
    assert.equal(Object.keys(w.pinData ?? {}).length, 0);
    const names = new Set(w.nodes.map(n => n.name));
    assert.equal(names.size, w.nodes.length);
    for (const n of w.nodes) {
      assert.ok(!n.credentials);
      if (n.type.endsWith('.gmail')) assert.equal(n.parameters.sendTo, 'your-email@example.invalid');
      if (n.type.endsWith('.dataTable')) assert.equal(n.parameters.dataTableId.value, '');
    }
    for (const [source, outputs] of Object.entries(w.connections)) {
      assert.ok(names.has(source), `Unknown source: ${source}`);
      for (const branch of outputs.main ?? []) for (const e of branch) assert.ok(names.has(e.node));
    }
  }
  assert.equal(main.settings.timezone, 'Europe/Berlin');
  const schedule = node(main, 'Schedule Trigger');
  assert.equal(schedule.typeVersion, 1.4);
  assert.equal(schedule.parameters.rule.interval[0].triggerAtHour, 8);
  assert.equal(schedule.parameters.misfirePolicy, 'coalesce_owner');
  assert.equal(schedule.parameters.misfireGraceSeconds, 0);
  assert.equal(main.connections['Send a message'].main[0][0].node, 'Restore Job Records');
  assert.equal(main.connections['Restore Job Records'].main[0][0].node, 'Upsert row(s)');
  assert.ok(!sandbox.nodes.some(n => n.type.endsWith('.dataTable')));
  assert.equal(sandbox.nodes.find(n => n.type.endsWith('googleGemini')).parameters.messages.values[0].content,
    main.nodes.find(n => n.type.endsWith('googleGemini')).parameters.messages.values[0].content);
});

const base = {
  german: 'optional', german_wording: 'German is optional.', german_cefr: null,
  english: 'required', weekly_hours_min: 16, weekly_hours_max: 20,
  country_status: 'germany', location_fit: 'high', location_reason: 'Demo: Aachen / remote in Germany.',
  career_fit: 'high', career_fit_reason: 'The fictional role aligns with AI automation, analytics and workflow development.',
  skill_gaps: [], evidence: ['Synthetic evidence only.']
};
const validate = analysis => runExpr(node(main, 'Validate AI Response').parameters.conditions.conditions[0].leftValue, { $json: { analysis } });
const classify = analysis => {
  const job = { analysis };
  for (const field of node(main, 'Check Suitability').parameters.assignments.assignments) {
    job[field.name] = runExpr(field.value, { $json: job });
  }
  const decide = node(main, 'Initial Screening').parameters.assignments.assignments.find(a => a.name === 'screening_status').value;
  job.screening_status = runExpr(decide, { $json: job });
  return job;
};
const cases = [
  ['Compatible role', {}, ['pass','pass','pass','pass']],
  ['Incompatible location', { location_fit: 'low' }, ['pass','pass','not_suitable','not_suitable']],
  ['Mandatory C1', { german: 'required', german_cefr: 'C1' }, ['not_suitable','pass','pass','not_suitable']],
  ['25–30 working hours', { weekly_hours_min: 25, weekly_hours_max: 30 }, ['pass','not_suitable','pass','not_suitable']],
  ['Unspecified working hours', { weekly_hours_min: null, weekly_hours_max: null }, ['pass','review','pass','review']]
];
for (const [name, override, expected] of cases) check(`Screening: ${name}`, () => {
  const analysis = { ...base, ...override };
  assert.equal(validate(analysis), true);
  const result = classify(analysis);
  assert.deepEqual([result.german_match, result.hours_match, result.location_match, result.screening_status], expected);
  assert.equal(result.analysis.career_fit, 'high'); // Fixture property, not an LLM accuracy test.
});
check('Partial schema validation rejects null, absent country and invalid career enum', () => {
  assert.equal(validate(null), false);
  const incomplete = { ...base }; delete incomplete.country_status;
  assert.equal(validate(incomplete), false);
  assert.equal(validate({ ...base, career_fit: 'excellent' }), false);
});

const sampleRows = [
 ['Test A','not_suitable','high','Berlin','Fictional employer A',25,30],
 ['Working Student Product Operations','pass','medium','Aachen','Fictional employer B',16,20],
 ['Working Student Data Analytics','review','high','Cologne','Fictional employer C',null,null],
 ['Working Student AI Automation','pass','high','Aachen','Fictional employer D',16,20],
 ['Test E','review','low','Remote','Fictional employer E',null,null]
].map(([title,status,fit,location,company,min,max],i) => ({json: {
  title, company_name:company, location, remote:i!==0,
  url: `https://example.invalid/job-${i+1}`, description:'Fictional job listing text for testing only.',
  analysis:{...base, career_fit:fit, weekly_hours_min:min, weekly_hours_max:max},
  screening_status: status, career_fit:fit, location_reason:'Synthetic location reason.',
  career_fit_reason: fit==='high' ? 'The fictional role aligns with AI automation, analytics and workflow development.' : 'The fictional role has transferable experience opportunities.',
  skill_gaps:'', german_match:'pass', hours_match:status==='review'?'review':status==='not_suitable'?'not_suitable':'pass', location_match:status==='not_suitable'?'not_suitable':'pass'
}}));
let prepared;
check('19-column mapping and priority sorting of five shuffled items', () => {
  prepared = plain(runCode('Prepare Report', { $input: { all: () => sampleRows } }));
  assert.equal(prepared.length, 5);
  assert.deepEqual(prepared.map(r => r.json.title), ['Working Student AI Automation','Working Student Product Operations','Working Student Data Analytics','Test E','Test A']);
  for (const {json} of prepared) {
    assert.equal(Object.keys(json).length, 19);
    assert.equal('analysis' in json, false);
    assert.equal('description' in json, false);
  }
});
check('Restore records with original URL and company_name', () => {
  const output = plain(runCode('Restore Job Records', { $: name => { assert.equal(name,'Prepare Report'); return { all: () => prepared }; } }));
  assert.equal(output.length, 5);
  for (let i=0;i<output.length;i++) {
    assert.deepEqual(Object.keys(output[i].json), ['url','title','company_name','screening_status']);
    assert.equal(output[i].json.url, prepared[i].json.url);
    assert.equal(output[i].json.company_name, prepared[i].json.company);
  }
});
const render = rows => runExpr(node(main, 'Send a message').parameters.message, { $: name => { assert.equal(name,'Prepare Report'); return {all:()=>rows}; } });
check('HTML report escapes external text and excludes non-HTTPS links', () => {
  const malicious = [{json:{...prepared[0].json, title:'<script>alert(1)</script>', url:'javascript:alert(1)'}}];
  const html = render(malicious);
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('javascript:alert'));
  assert.ok(render(prepared).includes('Working Student AI Automation'));
  assert.ok(!render(prepared).includes('Test A'));
  assert.ok(render([prepared[4]]).includes('No suitable or reviewable opportunities found today.'));
});
if (process.argv.includes('--render-demo')) {
  writeFileSync(new URL('../assets/report-preview.html', import.meta.url), '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>JobScout AI – synthetic report preview</title></head><body style="margin:0">'+render(prepared)+'</body></html>');
  console.log('Wrote synthetic report preview.');
}
console.log(`\n${tests.length}/${tests.length} offline checks passed; no API, email, database or n8n calls were made.`);
