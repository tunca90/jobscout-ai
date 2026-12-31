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
  assert.equal(schedule.parameters.rule.interval[0].triggerAtMinute, 3);
  assert.equal(node(main, 'RSS Read').parameters.url, 'https://example.invalid/rwth-feed.xml');
  assert.equal(node(main, 'Check New RWTH Jobs').parameters.filters.conditions[0].keyValue, '={{ $json.link }}');
  assert.equal(node(main, 'Limit').parameters.maxItems, 5);
  assert.equal(node(main, 'Normalize RWTH Jobs').parameters.mode, 'runOnceForEachItem');
  assert.equal(main.connections['Edit Fields'].main[0][0].node, 'Merge Job Sources');
  assert.equal(main.connections['Edit Fields'].main[0][0].index, 1);
  assert.equal(main.connections['Normalize RWTH Jobs'].main[0][0].node, 'Merge Job Sources');
  assert.equal(main.connections['Normalize RWTH Jobs'].main[0][0].index, 0);
  assert.equal(node(main, 'Merge Job Sources').parameters.numberInputs, 5);
  assert.equal(node(main, 'Juelich RSS Read').parameters.url, 'https://www.fz-juelich.de/++api++/@@rss?path=/Plone/de/karriere/stellenangebote&portal_type=Joboffer');
  assert.equal(node(main, 'Check New Juelich Jobs').parameters.filters.conditions[0].keyValue, '={{ $json.link }}');
  assert.equal(node(main, 'Sort Juelich Jobs').parameters.sortFieldsUi.sortField[0].fieldName, 'isoDate');
  assert.equal(node(main, 'Sort Juelich Jobs').parameters.sortFieldsUi.sortField[0].order, 'descending');
  assert.equal(node(main, 'Limit Juelich Jobs').parameters.maxItems, 5);
  assert.equal(node(main, 'Fetch Juelich Job Details').parameters.options.batching.batch.batchSize, 1);
  assert.equal(node(main, 'Extract Juelich Job Details').parameters.extractionValues.values[0].cssSelector, 'script[type="application/ld+json"]');
  assert.equal(node(main, 'Normalize Juelich Jobs').parameters.mode, 'runOnceForEachItem');
  assert.equal(main.connections['Normalize Juelich Jobs'].main[0][0].node, 'Merge Job Sources');
  assert.equal(main.connections['Normalize Juelich Jobs'].main[0][0].index, 2);
  for (const trigger of ['When clicking ‘Execute workflow’', 'Schedule Trigger']) {
    assert.ok(main.connections[trigger].main[0].some(e => e.node === 'Juelich RSS Read'));
  }
  assert.equal(main.connections['Merge Job Sources'].main[0][0].node, 'Validate and Deduplicate Candidates');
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
  additional_requirements_match: 'pass', additional_requirements_reason: 'Synthetic eligibility confirmed.', skill_gaps: [], evidence: ['Synthetic evidence only.']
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
  ['Mandatory C2', { german: 'required', german_cefr: 'C2' }, ['not_suitable','pass','pass','not_suitable']],
  ['Compound B2/C1', { german: 'required', german_cefr: 'B2/C1' }, ['not_suitable','pass','pass','not_suitable']],
  ['Compound A2-B1', { german: 'required', german_cefr: 'A2-B1' }, ['pass','pass','pass','pass']],
  ['Mixed B1/B2', { german: 'required', german_cefr: 'B1/B2' }, ['review','pass','pass','review']],
  ['Unspecified mandatory German', { german: 'required', german_cefr: null }, ['review','pass','pass','review']],
  ['Explicit B2 bis C1', { german: 'required', german_cefr: 'B2 bis C1' }, ['not_suitable','pass','pass','not_suitable']],
  ['Unrecognized CEFR wording', { german: 'required', german_cefr: 'Sehr gute Deutschkenntnisse' }, ['review','pass','pass','review']],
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

check('RSS normalization preserves linked URLs, distinct records, and unknown remote status', () => {
  const inputs = [
    { title: 'Synthetic Research\nAssistant', department: 'Fictional department', job_details: ' * Einsatzort: Aachen\n * Arbeitszeit: 12 Std.', description: 'Synthetic requirements.' },
    { title: 'Synthetic Data Assistant', department: 'Fictional department', job_details: ' * Location: Cologne', description: 'Fictional job.' }
  ];
  const normalized = inputs.map((input, i) => plain(runCode('Normalize RWTH Jobs', {
    $json: input,
    $: name => { assert.equal(name, 'RSS Read'); return {item:{json:{link:`https://example.invalid/rss-job-${i}`,isoDate:'2026-01-01T00:00:00.000Z'}}}; }
  })).json);
  assert.equal(normalized[0].title, 'Synthetic Research Assistant');
  assert.equal(normalized[0].location, 'Aachen');
  assert.equal(normalized[1].location, 'Cologne');
  assert.ok(normalized.every(j => j.source === 'rwth' && j.remote === null && j.description.includes('Fictional department')));
  assert.notEqual(normalized[0].url, normalized[1].url);
  assert.ok(normalized[0].description.includes('12 Std.'));
});

check('Jülich title filtering accepts student roles and rejects school internships and unrelated jobs', () => {
  const expr = node(main, 'Filter Juelich Jobs').parameters.conditions.conditions[0].leftValue;
  for (const title of ['Werkstudent:in Datenanalyse', 'Studentische Hilfskraft', 'Research Internship', 'Praktikum im Projektmanagement']) {
    assert.equal(runExpr(expr, { $json: { title } }), true);
  }
  for (const title of ['Pflichtpraktikum für Schüler:innen', 'Doktorand:in', 'Full-time engineer', '']) {
    assert.equal(runExpr(expr, { $json: { title } }), false);
  }
});

const fixtureJobPosting = {
  '@context': 'https://schema.org/',
  '@type': 'JobPosting',
  title: 'Synthetic Student Researcher',
  description: '<p>Fictional research work and data analysis.</p>',
  hiringOrganization: { name: 'Fictional institute' },
  jobLocation: { address: { addressLocality: 'Sample city' } },
  datePosted: '2026-01-01',
  validThrough: '2026-03-01'
};
const runJuelich = (data, i) => plain(runCode('Normalize Juelich Jobs', {
  $json: { job_data: data },
  $: name => {
    assert.equal(name, 'Limit Juelich Jobs');
    return { item: { json: {
      title: 'Fictional fallback title', link: `https://example.invalid/juelich-${i}`, isoDate: '2026-01-01T10:00:00.000Z'
    } } };
  }
})).json;

check('Jülich JSON-LD maps structured data and preserves distinct RSS URLs', () => {
  const a = runJuelich(['{malformed', JSON.stringify(fixtureJobPosting)], 1);
  const b = runJuelich([JSON.stringify({ '@graph': [{ '@type': 'WebPage' }, { ...fixtureJobPosting, jobLocationType: 'TELECOMMUTE' }] })], 2);
  assert.equal(a.title, fixtureJobPosting.title);
  assert.equal(a.company_name, 'Fictional institute');
  assert.equal(a.location, 'Sample city');
  assert.equal(a.description, fixtureJobPosting.description);
  assert.equal(a.source, 'juelich');
  assert.equal(a.remote, null);
  assert.equal(b.remote, true);
  assert.equal(a.application_deadline, '2026-03-01');
  assert.equal(a.published_at, '2026-01-01T10:00:00.000Z');
  assert.notEqual(a.url, b.url);
});

check('Jülich missing JobPosting or description emits a skipped-detail diagnostic', () => {
  assert.equal(runJuelich([JSON.stringify({ '@type': 'WebPage' })], 3).state, 'skipped_detail');
  assert.equal(runJuelich([JSON.stringify({ ...fixtureJobPosting, description: '' })], 4).state, 'skipped_detail');
});

const sampleRows = [
 ['Test A','not_suitable','high','Berlin','Fictional employer A',25,30],
 ['Working Student Product Operations','pass','medium','Aachen','Fictional employer B',16,20],
 ['Working Student Data Analytics','review','high','Cologne','Fictional employer C',null,null],
 ['Working Student AI Automation','pass','high','Aachen','Fictional employer D',16,20],
 ['Test E','review','low','Remote','Fictional employer E',null,null]
].map(([title,status,fit,location,company,min,max],i) => ({json: {
  title, company_name:company, location, remote:i!==0, source:['arbeitnow','rwth','juelich','juelich','arbeitnow'][i],
  url: `https://example.invalid/job-${i+1}`, description:'Fictional job listing text for testing only.',
  analysis:{...base, career_fit:fit, weekly_hours_min:min, weekly_hours_max:max},
  screening_status: status, career_fit:fit, location_reason:'Synthetic location reason.',
  career_fit_reason: fit==='high' ? 'The fictional role aligns with AI automation, analytics and workflow development.' : 'The fictional role has transferable experience opportunities.',
  skill_gaps:'', additional_requirements_match:'pass', additional_requirements_reason:'Synthetic eligibility confirmed.', description_quality:'full', german_match:'pass', hours_match:status==='review'?'review':status==='not_suitable'?'not_suitable':'pass', location_match:status==='not_suitable'?'not_suitable':'pass'
}}));
let prepared;
check('24-field mapping, source preservation, and priority sorting of five shuffled items', () => {
  prepared = plain(runCode('Prepare Report', { $input: { all: () => sampleRows } }));
  assert.equal(prepared.length, 5);
  assert.deepEqual(prepared.map(r => r.json.title), ['Working Student AI Automation','Working Student Product Operations','Working Student Data Analytics','Test E','Test A']);
  for (const {json} of prepared) {
    assert.equal(Object.keys(json).length, 24);
    assert.ok(['rwth','arbeitnow','juelich'].includes(json.source));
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
const render = rows => runExpr(node(main, 'Send a message').parameters.message, { $: name => { if(name === 'Prepare Report') return {all:()=>rows}; assert.equal(name,'Merge Job Sources'); return {all:()=>[]}; } });
check('HTML report escapes external text and excludes non-HTTPS links', () => {
  const malicious = [{json:{...prepared[0].json, title:'<script>alert(1)</script>', url:'javascript:alert(1)'}}];
  const html = render(malicious);
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('javascript:alert'));
  assert.ok(render(prepared).includes('Working Student AI Automation'));
  assert.ok(!render(prepared).includes('Test A'));
  assert.ok(!render(prepared).includes('Test E'));
  assert.ok(render([prepared[4]]).includes('No priority opportunities found today.'));
  assert.ok(render([prepared[3]]).includes('No priority opportunities found today.'));
  assert.ok(render(prepared).includes('RWTH Aachen: 1'));
  assert.ok(render(prepared).includes('Arbeitnow: 2'));
  assert.ok(render(prepared).includes('Forschungszentrum Jülich: 2'));
});
check('Additional mandatory requirements and low career fit affect screening', () => {
  assert.equal(classify({...base, additional_requirements_match:'not_suitable'}).screening_status, 'not_suitable');
  assert.equal(classify({...base, additional_requirements_match:'review'}).screening_status, 'review');
  assert.equal(classify({...base, career_fit:'low'}).screening_status, 'not_suitable');
  assert.equal(validate({...base, additional_requirements_match:'invalid'}), false);
});
check('Personio workzag-jobs XML mapping and malformed response diagnostics', () => {
  const valid = {json:{'workzag-jobs':{position:{id:'123',name:'Synthetic Working Student',employmentType:'student',schedule:'part-time',office:'Example city',jobDescriptions:{jobDescription:{name:'Tasks',value:'Synthetic data analysis'}}}}}};
  const out = plain(runCode('Normalize Personio Jobs', {$input:{all:()=>[valid]}}));
  assert.equal(out[0].json.source,'personio');
  assert.equal(out[0].json.description_quality,'full');
  assert.equal(out[1].json.state,'ok');
  assert.equal(out[1].json.retained,1);
  const bad = plain(runCode('Normalize Personio Jobs', {$input:{all:()=>[{json:{error:'synthetic failure'}}]}}));
  assert.equal(bad[0].json.state,'error');
});
check('API diagnostics distinguish malformed response from valid zero candidates; Jooble off', () => {
  const configs = [{json:{source:'jobicy',board:'Jobicy'}},{json:{source:'remotive',board:'Remotive'}}];
  const out = plain(runCode('Normalize Public APIs', {$:()=>({all:()=>configs}),$input:{all:()=>[{json:{data:'not json'}},{json:{data:{jobs:[]}}}]}}));
  assert.deepEqual(out.map(x=>[x.json.board,x.json.state]),[['Jobicy','error'],['Remotive','ok'],['Jooble','disabled']]);
});
check('Cross-source duplicates prefer direct employer records; known distant on-site roles removed', () => {
  const job = {title:'Synthetic Student Assistant',company_name:'Fictional employer',location:'Aachen',url:'https://example.invalid/job',description:'Synthetic duties',remote:false};
  const items = [{json:{...job,source:'jobicy',url:job.url+'?utm_source=demo'}},{json:{...job,source:'personio'}},{json:{...job,title:'Other job',url:'https://example.invalid/other',source:'jobicy',location:'Berlin',description:'On-site work',remote:true}}];
  const out = plain(runCode('Validate and Deduplicate Candidates',{$input:{all:()=>items}}));
  assert.equal(out.length,1); assert.equal(out[0].json.source,'personio');
  const empty = plain(runCode('Validate and Deduplicate Candidates',{$input:{all:()=>[]}}));
  assert.equal(empty[0].json._no_candidates,true);
});
check('Fair budget caps analysis at 15 jobs and includes competing sources', () => {
  const items = ['rwth','personio','jobicy'].flatMap(source=>Array.from({length:20},(_,i)=>({json:{source,title:'Working Student '+i,url:'https://example.invalid/'+source+'/'+i}})));
  const out = plain(runCode('Fair Analysis Budget',{$input:{all:()=>items}}));
  assert.equal(out.length,15);
  for(const source of ['rwth','personio','jobicy']) assert.equal(out.filter(x=>x.json.source===source).length,5);
  const none = plain(runCode('Fair Analysis Budget',{$input:{all:()=>[{json:{_no_candidates:true}}]}}));
  assert.equal(none[0].json._no_candidates,true);
});
check('PDF rendering escapes external text and graph attaches generated binary before history update', () => {
  const risky = {json:{...prepared[0].json,title:'<script>alert(1)</script>',url:'javascript:alert(1)'}};
  const out = plain(runCode('Build PDF Report',{$input:{all:()=>[risky,...prepared]}}));
  const html = out[0].json.html;
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('<script>') && !html.includes('javascript:alert'));
  assert.ok(html.includes('Working Student AI Automation'));
  assert.equal(main.connections['Prepare Report'].main[0][0].node,'Build PDF Report');
  assert.equal(main.connections['Build PDF Report'].main[0][0].node,'Convert to File1');
  assert.equal(main.connections['Convert to File1'].main[0][0].node,'Generate PDF');
  assert.equal(main.connections['Generate PDF'].main[0][0].node,'Send a message');
  assert.equal(node(main,'Generate PDF').parameters.bodyParameters.parameters[0].inputDataFieldName,'data');
});
check('No-candidates path produces a separate report', () => {
  const expr = node(main,'Any New Candidates').parameters.conditions.conditions[0].leftValue;
  assert.equal(runExpr(expr,{$json:{_no_candidates:true}}),false);
  assert.equal(runExpr(expr,{$json:{title:'Synthetic job'}}),true);
  assert.equal(main.connections['Any New Candidates'].main[1][0].node,'Send No New Jobs Report');
  const html = runExpr(node(main,'Send No New Jobs Report').parameters.message,{$:()=>({all:()=>[{json:{_source_diagnostic:true,board:'Synthetic',state:'error',retained:0}}]})});
  assert.ok(html.includes('Synthetic: error'));
});
if (process.argv.includes('--render-demo')) {
  const pdfHtml = runCode('Build PDF Report',{$input:{all:()=>prepared}})[0].json.html;
  writeFileSync(new URL('../assets/pdf-report-preview.html', import.meta.url),pdfHtml);

  writeFileSync(new URL('../assets/report-preview.html', import.meta.url), '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>JobScout AI – synthetic report preview</title></head><body style="margin:0">'+render(prepared)+'</body></html>');
  console.log('Wrote synthetic report preview.');
}
console.log(`\n${tests.length}/${tests.length} offline checks passed; no API, email, database or n8n calls were made.`);
