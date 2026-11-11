// Bundle with esbuild, replacing ../electron/mission/store with a fixture
// readApiKey export. This check never accesses stored credentials or a network.
import assert from 'node:assert/strict';
import { reason } from '../electron/mission/provider';
import type { Settings } from '../src/mission/types';

const settings: Settings = { provider: 'openai', model: 'fixture-model', baseUrl: 'http://localhost/v1', concurrency: 1, timeoutSeconds: 10, autoRepair: false, hasApiKey: false, codexAvailable: false };
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jT1kAAAAASUVORK5CYII=';
const originalFetch = globalThis.fetch;
const encoder = new TextEncoder();
const event = (data: unknown) => `data: ${JSON.stringify(data)}\r\n\r\n`;
function stream(parts: string[]) {
  // Deliberately split every UTF-8 byte, including line endings and emoji.
  const bytes = encoder.encode(parts.join(''));
  let offset = 0;
  return new Response(new ReadableStream({ pull(controller) {
    if (offset < bytes.length) controller.enqueue(bytes.slice(offset, ++offset));
    else controller.close();
  } }), { headers: { 'content-type': 'text/event-stream' } });
}
const signal = () => new AbortController().signal;

async function main() {
  try {
    for(const provider of ['compatible','openai'] as const){
      let sent:any;
      globalThis.fetch=async(_url,init)=>{sent=JSON.parse(init!.body as string);return Response.json(provider==='compatible'?{choices:[{message:{content:'{"ok":true}'},finish_reason:'stop'}]}:{output:[{content:[{type:'output_text',text:'{"ok":true}'}]}]});};
      await reason({...settings,provider,baseUrl:'https://api.deepseek.com',model:'deepseek-flash'},'',{},signal());
      assert.equal('max_tokens' in sent,false,'Unlimited requests must not carry a hidden output cap');
      assert.equal('max_output_tokens' in sent,false,'Unlimited Responses requests must not carry a hidden output cap');
      await reason({...settings,provider},'',{},signal(),{maxOutputTokens:512});
      assert.equal(sent[provider==='compatible'?'max_tokens':'max_output_tokens'],512,'Explicit per-request limits remain supported');
    }

    const deepseek={...settings,provider:'compatible' as const,baseUrl:'https://api.deepseek.com',model:'deepseek-flash'};
    // SSE envelopes and private reasoning can exceed 2 MB even when the action
    // JSON is tiny. Process frames incrementally instead of capping wire bytes.
    const reasoningFrame=encoder.encode(event({choices:[{index:0,delta:{reasoning_content:'r'.repeat(200)}}]}));
    const frameCount=Math.ceil(2_100_000/reasoningFrame.length);let frameIndex=0;
    globalThis.fetch=async()=>new Response(new ReadableStream({pull(controller){
      if(frameIndex++<frameCount)controller.enqueue(reasoningFrame);
      else{controller.enqueue(encoder.encode(event({choices:[{index:0,delta:{content:'{"ok":true}'},finish_reason:'stop'}]})+'data: [DONE]\n\n'));controller.close();}
    }}),{headers:{'content-type':'text/event-stream'}});
    assert.deepEqual((await reason(deepseek,'',{},signal())).value,{ok:true},'A valid DeepSeek stream must survive more than 2 MB of wire data');
    const published:string[]=[];
    globalThis.fetch=async()=>stream([event({choices:[{index:0,delta:{reasoning_content:'Private reasoning'}}]}),event({choices:[{index:0,delta:{content:'{"ok":true}'},finish_reason:'stop'}],usage:{prompt_tokens:10,completion_tokens:4000}}),'data: [DONE]\n\n']);
    assert.deepEqual((await reason(deepseek,'',{},signal(),{onText:text=>published.push(text)})).value,{ok:true});
    assert.deepEqual(published,['{"ok":true}'],'Reasoning content must not become action JSON or visible output');
    for(const [finish,pattern] of [['length',/output or context limit.*length/],['content_filter',/content_filter/],['insufficient_system_resource',/insufficient_system_resource/],['aborted',/aborted/]] as const){
      for(const streaming of [false,true]){
        let requests=0;
        globalThis.fetch=async()=>{requests++;const data={choices:[{index:0,message:{content:'{"ok":true}'},delta:{content:'{"ok":true}'},finish_reason:finish}]};return streaming?stream([event(data),'data: [DONE]\n\n']):Response.json(data);};
        await assert.rejects(reason(deepseek,'',{},signal()),pattern);
        assert.equal(requests,1,'Incomplete responses must not be replayed automatically');
      }
    }
    for (const provider of ['openai', 'anthropic', 'compatible'] as const) {
      const updates: string[] = [];
      let sent: any;
      const parts = provider === 'openai' ? [
        event({ type: 'response.output_text.delta', delta: '{"reply":"' }),
        event({ type: 'response.output_text.delta', delta: 'Hello 🌍"}' }),
        event({ type: 'response.completed', response: { output: [{ content: [{ type: 'output_text', text: '{"reply":"Hello 🌍"}' }] }], usage: { input_tokens: 12, output_tokens: 5, input_tokens_details: { cached_tokens: 3 } } } }),
      ] : provider === 'anthropic' ? [
        event({ type: 'message_start', message: { usage: { input_tokens: 7, cache_read_input_tokens: 3, cache_creation_input_tokens: 2, output_tokens: 1 } } }),
        event({ type: 'content_block_delta', delta: { type: 'thinking_delta', thinking: 'Private reasoning' } }),
        event({ type: 'content_block_delta', delta: { type: 'text_delta', text: '{"reply":"' } }),
        event({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'Hello 🌍"}' } }),
        event({ type: 'message_delta', usage: { output_tokens: 5 } }),
        event({ type: 'message_stop' }),
      ] : [
        event({ choices: [{ index: 0, delta: { tool_calls: [{ function: { arguments: 'never execute' } }] } }] }),
        event({ choices: [{ index: 0, delta: { content: '{"reply":"' } }] }),
        event({ choices: [{ index: 0, delta: { content: 'Hello 🌍"}' } }] }),
        event({ choices: [], usage: { prompt_tokens: 12, completion_tokens: 5, prompt_tokens_details: { cached_tokens: 3 } } }),
        'data: [DONE]\r\n\r\n',
      ];
      globalThis.fetch = async (_url, init) => { sent = JSON.parse(init!.body as string); return stream(parts); };
      const result = await reason({ ...settings, provider }, 'Return JSON.', {}, signal(), { images: [{ dataUrl: png, label: 'Current tab' }], onText: text => updates.push(text) });
      assert.deepEqual(result.value, { reply: 'Hello 🌍' });
      assert.deepEqual(updates, ['{"reply":"', '{"reply":"Hello 🌍"}']);
      assert.deepEqual(result.usage, { modelCalls: 1, inputTokens: 12, outputTokens: 5, cachedInputTokens: 3 });
      assert.equal(sent.stream, true);
      const content = provider === 'openai' ? sent.input[0].content : sent.messages.at(-1).content;
      assert.equal(content[1].text, 'Current tab');
      assert.equal(content[2].type, provider === 'openai' ? 'input_image' : provider === 'anthropic' ? 'image' : 'image_url');
    }

    // Retry only explicit transient rejections, before exposing any text.
    let calls = 0;
    globalThis.fetch = async () => ++calls < 3 ? new Response('', { status: 503, headers: { 'retry-after': '0' } }) : stream([
      event({ choices: [{ index: 0, delta: { content: '{"ok":true}' } }] }), 'data: [DONE]\n\n',
    ]);
    const updates: string[] = [];
    const compatible = { ...settings, provider: 'compatible' as const };
    await reason(compatible, '', {}, signal(), { onText: text => updates.push(text) });
    assert.equal(calls, 3);
    assert.deepEqual(updates, ['{"ok":true}']);

    calls = 0;
    globalThis.fetch = async () => { calls++; return new Response('', { status: 401 }); };
    await assert.rejects(reason(compatible, '', {}, signal()), /HTTP 401/);
    assert.equal(calls, 1);

    calls = 0;
    globalThis.fetch = async () => { calls++; return new Response('', { status: 429, headers: { 'retry-after': '0' } }); };
    await assert.rejects(reason(compatible, '', {}, signal()), /HTTP 429/);
    assert.equal(calls, 3, 'Transient retries are bounded');

    calls=0;
    globalThis.fetch=async()=>{calls++;if(calls===1){const error=new TypeError('fetch failed');Object.assign(error,{cause:{code:'ECONNRESET'}});throw error;}return stream([event({choices:[{index:0,delta:{content:'{"ok":true}'}}]}),'data: [DONE]\n\n']);};
    assert.deepEqual((await reason(compatible,'',{},signal())).value,{ok:true});
    assert.equal(calls,2,'A dropped connection before headers can retry safely');

    calls = 0;
    globalThis.fetch = async () => { calls++; return stream([event({ choices: [{ index: 0, delta: { content: '{"ok":true}' } }] })]); };
    await assert.rejects(reason(compatible, '', {}, signal()), /before the answer was complete/);
    assert.equal(calls, 1, 'Never retry a partial stream, even when its JSON looks complete');

    const controller = new AbortController();
    calls = 0;
    globalThis.fetch = async () => { calls++; setTimeout(() => controller.abort(), 10); return new Response('', { status: 429, headers: { 'retry-after': '60' } }); };
    await assert.rejects(reason(compatible, '', {}, controller.signal), { name: 'AbortError' });
    assert.equal(calls, 1, 'Cancellation interrupts retry delay');

    const duringStream = new AbortController();
    calls = 0;
    globalThis.fetch = async () => { calls++; return stream([
      event({ choices: [{ index: 0, delta: { content: '{"ok":' } }] }),
      event({ choices: [{ index: 0, delta: { content: 'true}' } }] }), 'data: [DONE]\n\n',
    ]); };
    const partial: string[] = [];
    await assert.rejects(reason(compatible, '', {}, duringStream.signal, { onText: text => { partial.push(text); duringStream.abort(); } }), { name: 'AbortError' });
    assert.deepEqual(partial, ['{"ok":']);
    assert.equal(calls, 1, 'Cancellation interrupts streaming without replay');

    globalThis.fetch = async () => { throw new Error('Invalid images must fail before fetch'); };
    await assert.rejects(reason(compatible, '', {}, signal(), { images: [{ dataUrl: 'data:image/png;base64,YWJjZA==' }] }), /Invalid screenshot/);
    await assert.rejects(reason(compatible, '', {}, signal(), { images: Array.from({ length: 5 }, () => ({ dataUrl: png })) }), /at most four/);

    // Compatible servers may return a normal JSON response despite stream:true.
    globalThis.fetch = async () => Response.json({ choices: [{ message: { content: '{"ok":true}' } }], usage: { prompt_tokens: 9, completion_tokens: 4 } });
    assert.deepEqual((await reason(compatible, '', {}, signal())).value, { ok: true });
    console.log('Provider fixtures passed: three SSE formats, image inputs, usage, retries, cancellation, truncation, JSON fallback.');
  } finally { globalThis.fetch = originalFetch; }
}

void main().catch(error => { console.error(error); process.exitCode = 1; });
