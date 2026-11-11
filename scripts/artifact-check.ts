import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ArtifactStore } from '../electron/master/artifacts';
import type { Settings } from '../src/mission/types';
const settings: Settings = { provider: 'codex', model: '', baseUrl: 'https://api.openai.com/v1', concurrency: 4, timeoutSeconds: 35, autoRepair: true, hasApiKey: false, codexAvailable: true };
const signal = new AbortController().signal;

export async function run(root: string) {
  const store = new ArtifactStore(root);
  const goal = 'goal-test';
  const opts = { settings, signal };
  const content = '# Reykjavík report\n\nCafé and íslenska.\n\n## Comparison\n\n| Name | Value |\n| --- | --- |\n| Alpha | 10 |';
  const pdf = await store.create(goal, { name: 'Report', format: 'pdf', content }, opts);
  const docx = await store.create(goal, { name: 'Report.docx', format: 'docx', content }, opts);
  const pdfBytes = (await store.read(goal, pdf.id)).bytes;
  const docxBytes = (await store.read(goal, docx.id)).bytes;
  assert.equal(pdfBytes.subarray(0, 5).toString(), '%PDF-');
  assert.equal(docxBytes.subarray(0, 2).toString(), 'PK');
  const requireRepo = createRequire(path.join(process.cwd(), 'package.json'));
  const parsedPdf = await requireRepo('pdf-parse/lib/pdf-parse.js')(pdfBytes);
  const parsedDocx = await requireRepo('mammoth').extractRawText({ buffer: docxBytes });
  for (const text of [parsedPdf.text, parsedDocx.value]) for (const word of ['Reykjavík', 'íslenska', 'Comparison', 'Alpha']) assert.ok(text.includes(word), `real document preserves ${word}`);
  const csv = await store.create(goal, { name: 'data.csv', format: 'csv', rows: [['name', 'value'], ['A,"B', '=SUM(1,2)'], ['tab', '\t=HYPERLINK("bad")']] }, opts);
  const csvText = (await store.read(goal, csv.id)).bytes.toString();
  assert.ok(csvText.includes('"A,""B"')); assert.ok(csvText.includes("'=SUM(1,2)")); assert.ok(csvText.includes("'\t=HYPERLINK"));
  const numericCsv = await store.create('numeric-goal', { name: 'numbers', format: 'csv', rows: [[-12.5, 0, 12.5, '-12.5', '=SUM(1,2)']] }, opts);
  assert.equal((await store.read('numeric-goal', numericCsv.id)).bytes.toString(), '-12.5,0,12.5,\'-12.5,"\'=SUM(1,2)"\r\n');
  const revised = await store.create(goal, { name: 'data.csv', format: 'csv', rows: [['fixed', 12]], previousId: csv.id }, opts);
  assert.equal(revised.previousId, csv.id); assert.notEqual(revised.id, csv.id);
  assert.equal((await new ArtifactStore(root).list(goal)).length, 4);
  assert.deepEqual((await store.readSpec(goal, revised.id)).rows, [['fixed', 12]]);
  assert.equal((await store.read(goal, csv.id)).bytes.toString(), csvText);
  for (const spec of [{ name: '../escape.txt', format: 'txt', content: 'x' }, { name: 'bad.exe', format: 'txt', content: 'x' }, { name: 'CON.txt', format: 'txt', content: 'x' }, { name: 'x', format: 'exe', content: 'x' }]) await assert.rejects(store.create(goal, spec, opts));
  await assert.rejects(store.list('../outside')); await assert.rejects(store.read(goal, '../../outside'));
  await assert.rejects(store.create(goal, { name: 'x', format: 'txt', content: 'x', previousId: 'missing' }, opts));
  await assert.rejects(store.create(goal, { name: 'x', format: 'png', prompt: 'A cat' }, opts), /capable|connection|support/i);
  const aborted = new AbortController(); aborted.abort();
  await assert.rejects(store.create(goal, { name: 'x', format: 'txt', content: 'x' }, { ...opts, signal: aborted.signal }), /abort/i);
  const originalFetch = globalThis.fetch;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD3sAAAAASUVORK5CYII=', 'base64');
  const wav = Buffer.alloc(48); wav.write('RIFF'); wav.writeUInt32LE(40, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(24000, 24); wav.writeUInt32LE(48000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(4, 40);
  let calls = 0;
  try {
    globalThis.fetch = (async (url, init) => {
      calls++; const body = JSON.parse(String(init?.body));
      assert.equal((init?.headers as Record<string, string>).Authorization, 'Bearer saved-test-key');
      assert.equal(init?.redirect, 'error'); assert.equal(init?.signal, signal);
      if (String(url).endsWith('/images/generations')) {
        assert.equal(body.prompt, 'A cat'); assert.equal(body.output_format, 'png'); assert.equal(body.model, 'gpt-image-2.5-sunburst');
        return new Response(JSON.stringify({ data: [{ b64_json: png.toString('base64') }] }), { headers: { 'Content-Type': 'application/json' } });
      }
      assert.ok(String(url).endsWith('/audio/speech')); assert.equal(body.input, 'Hello Iceland'); assert.equal(body.response_format, 'wav'); assert.equal(body.voice, 'alloy');
      return new Response(wav, { headers: { 'Content-Type': 'audio/wav' } });
    }) as typeof fetch;
    const connection = { ...settings, provider: 'openai' as const };
    const image = await store.create(goal, { name: 'cat', format: 'png', prompt: 'A cat' }, { settings: connection, signal });
    assert.deepEqual((await store.read(goal, image.id)).bytes, png); assert.equal(image.size, png.length);
    const audio = await store.create(goal, { name: 'hello', format: 'wav', prompt: 'Hello Iceland' }, { settings: connection, signal });
    assert.deepEqual((await store.read(goal, audio.id)).bytes, wav); assert.equal(audio.mime, 'audio/wav'); assert.equal(calls, 2);
    globalThis.fetch = (async () => new Response(JSON.stringify({ data: [{ url: 'https://evil.example/x.png' }] }))) as typeof fetch;
    await assert.rejects(store.create(goal, { name: 'cat', format: 'png', prompt: 'A cat' }, { settings: connection, signal }), /base64|inline/i);
    globalThis.fetch = (async () => new Response(JSON.stringify({ data: [{ b64_json: Buffer.from('not an image').toString('base64') }] }))) as typeof fetch;
    await assert.rejects(store.create(goal, { name: 'cat', format: 'png', prompt: 'A cat' }, { settings: connection, signal }), /image|format|invalid/i);
    await assert.rejects(store.create(goal, { name: 'cat', format: 'png', prompt: 'A cat' }, { settings: { ...connection, provider: 'compatible', baseUrl: 'http://evil.example/v1' }, signal }), /HTTPS|endpoint/i);
    globalThis.fetch = (async () => { aborted.abort(); throw new DOMException('Aborted', 'AbortError'); }) as typeof fetch;
    await assert.rejects(store.create(goal, { name: 'cat', format: 'png', prompt: 'A cat' }, { settings: connection, signal }), /abort/i);
  } finally { globalThis.fetch = originalFetch; }
  assert.ok((await readdir(path.join(root, goal))).every(name => !name.startsWith('.')));
  assert.equal((await readFile(path.join(root, goal, pdf.id, 'data'))).length, pdf.size);
  await store.removeGoal(goal); assert.deepEqual(await store.list(goal), []);
  console.log('Artifact checks passed: parsed Unicode PDF/DOCX, escaped CSV, versions/restart, validation/abort, real media API contracts and bytes.');
}
