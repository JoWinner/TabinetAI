import type { Settings } from '../../src/mission/types';
import { readApiKey } from '../mission/store';

export type MediaFormat = 'png' | 'jpeg' | 'webp' | 'mp3' | 'wav';
export interface MediaSpec { format: MediaFormat; prompt?: string; content?: string; model?: string; voice?: string }

// API contracts: https://developers.openai.com/api/reference/resources/images/methods/generate
// https://developers.openai.com/api/reference/resources/audio/subresources/speech/methods/create
export async function generateMedia(spec: MediaSpec, settings: Settings, signal: AbortSignal): Promise<Buffer> {
  signal.throwIfAborted();
  if (settings.provider !== 'openai' && settings.provider !== 'compatible') {
    throw Error('This connection does not support image or speech generation. Choose OpenAI or a compatible connection with a capable image or speech model. Documents can still be created with your current AI.');
  }
  const endpoint = new URL(settings.provider === 'openai' ? 'https://api.openai.com/v1' : settings.baseUrl);
  if (endpoint.username || endpoint.password || endpoint.search || endpoint.hash || (endpoint.protocol !== 'https:' && !(endpoint.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname)))) {
    throw Error('Media endpoints require HTTPS or a local AI endpoint, without credentials or query parameters in the URL.');
  }
  const image = ['png', 'jpeg', 'webp'].includes(spec.format);
  const prompt = (image ? spec.prompt : spec.content || spec.prompt)?.trim();
  if (!prompt) throw Error(image ? 'Describe the image to generate.' : 'Provide the exact words to speak in content or prompt.');
  const key = readApiKey(settings);
  if (!key && settings.provider === 'openai') throw Error('Add the API key for your selected connection before generating media.');
  // The selected chat model is not necessarily an image/speech model. A spec may explicitly
  // choose a capable model; otherwise use the media API defaults for this connection.
  const model = spec.model || (image ? 'gpt-image-2.5-sunburst' : 'gpt-4o-mini-tts');
  const body = image
    ? { model, prompt, n: 1, ...(model.startsWith('dall-e') ? { response_format: 'b64_json' } : { output_format: spec.format }) }
    : { model, input: prompt, voice: spec.voice || 'alloy', response_format: spec.format };
  if (image && model.startsWith('dall-e') && spec.format !== 'png') throw Error('DALL·E returns PNG images. Choose PNG or a GPT image model for JPEG/WebP.');
  const response = await fetch(`${endpoint.href.replace(/\/$/, '')}/${image ? 'images/generations' : 'audio/speech'}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify(body), signal, redirect: 'error',
  });
  if (!response.ok) throw Error(`The selected connection could not generate ${image ? 'this image' : 'speech'} (HTTP ${response.status}). Check that it supports ${image ? 'the image generation endpoint and model' : 'the speech endpoint and model'}, and review your API key and provider usage limits.`);
  let bytes: Buffer;
  if (image) {
    const result = await response.json() as { data?: { b64_json?: unknown }[] };
    const encoded = result?.data?.[0]?.b64_json;
    if (typeof encoded !== 'string' || !encoded || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded) || encoded.length % 4 !== 0) {
      // Never follow provider-supplied image URLs (signed URLs can target unrelated hosts).
      throw Error('The image endpoint must return inline base64 image bytes (b64_json). URL-only or text responses cannot be saved as an image.');
    }
    bytes = Buffer.from(encoded, 'base64');
  } else bytes = Buffer.from(await response.arrayBuffer());
  signal.throwIfAborted();
  validateMediaBytes(spec.format, bytes);
  return bytes;
}

function validateMediaBytes(format: MediaFormat, bytes: Buffer) {
  let valid = false;
  switch (format) {
    case 'png': valid = bytes.length >= 33 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) && bytes.includes(Buffer.from('IEND')); break;
    case 'jpeg': valid = bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9; break;
    case 'webp': valid = bytes.length >= 20 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP'; break;
    case 'wav': valid = bytes.length >= 44 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WAVE' && bytes.includes(Buffer.from('data')); break;
    case 'mp3': valid = bytes.length > 10 && (bytes.toString('ascii', 0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)); break;
  }
  if (!valid) throw Error(`The media endpoint returned invalid ${format.toUpperCase()} bytes. No file was saved. Choose a connection/model that supports this output format.`);
}
