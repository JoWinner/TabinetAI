import { randomUUID } from 'node:crypto';
import path from 'node:path';
import mammoth from 'mammoth';
// @ts-expect-error Legacy PDF.js is consumed by pdf-parse without declarations.
import pdfjs from 'pdf-parse/lib/pdf.js/v1.10.100/build/pdf.js';
import type { Attachment } from '../../src/master/types';

export const attachmentAccept = '.png,.jpg,.jpeg,.webp,.pdf,.docx,.txt,.md,.csv,.tsv,.json,.log,.xml,.html,.css,.js,.ts,.tsx,.py,.yaml,.yml';
// Text extraction never needs font code evaluation or external font fetching.
pdfjs.PDFJS.isEvalSupported = false;
pdfjs.PDFJS.disableFontFace = true;
pdfjs.PDFJS.disableWorker = true;

async function pdfText(bytes: Buffer): Promise<string> {
  const document = await pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, disableFontFace: true });
  try {
    let text = '';
    for (let i = 1; i <= Math.min(100, document.numPages); i++) {
      const page = await document.getPage(i), content = await page.getTextContent();
      text += content.items.map((item: { str: string }) => item.str).join(' ') + '\n';
      page.cleanup();
      if (text.length > 80000) break;
    }
    return text;
  } finally { await document.destroy(); }
}
const imageTypes: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
export async function prepareAttachment(name: string, raw: Uint8Array): Promise<Attachment> {
  if (typeof name !== 'string' || !name || name.length > 300 || !(raw instanceof Uint8Array) || raw.byteLength > 10 * 1024 * 1024 || !raw.byteLength) throw Error('Choose a nonempty file up to 10 MB.');
  const bytes = Buffer.from(raw), ext = path.extname(name).toLowerCase();
  const attachment: Attachment = { id: randomUUID(), name: path.basename(name), size: bytes.length, mime: imageTypes[ext] || 'text/plain' };
  if (imageTypes[ext]) {
    if (bytes.length > 4 * 1024 * 1024) throw Error('Images can be up to 4 MB each.');
    attachment.dataUrl = `data:${imageTypes[ext]};base64,${bytes.toString('base64')}`;
  } else {
    let text: string;
    if (ext === '.pdf') { attachment.mime = 'application/pdf'; text = await pdfText(bytes); }
    else if (ext === '.docx') { attachment.mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'; text = (await mammoth.extractRawText({ buffer: bytes })).value; }
    else if (attachmentAccept.split(',').includes(ext)) text = bytes.toString('utf8');
    else throw Error('Use an image, PDF, Word document, or text/code file. This file type cannot be read yet.');
    if (!text.trim()) throw Error('No readable text was found. For a scanned PDF, attach page images instead.');
    if (text.includes('\u0000')) throw Error('This file is not a readable text document.');
    attachment.text = text.slice(0, 80000) + (text.length > 80000 ? '\n[Only the first 80,000 characters were attached.]' : '');
  }
  return attachment;
}

export function validateAttachments(raw: Attachment[] = []): Attachment[] {
  if (!Array.isArray(raw) || raw.length > 4) throw Error('Attach up to four files per message.');
  let total = 0;
  return raw.map(a => {
    if (!a || typeof a.id !== 'string' || typeof a.name !== 'string' || a.name.length > 300 || typeof a.mime !== 'string' || !Number.isFinite(a.size) || a.size < 0 || a.size > 10 * 1024 * 1024 || (a.text !== undefined && (typeof a.text !== 'string' || a.text.length > 80200)) || (a.dataUrl !== undefined && (typeof a.dataUrl !== 'string' || a.dataUrl.length > 5600000 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(a.dataUrl))) || (!a.text && !a.dataUrl)) throw Error('That attachment is invalid. Remove it and attach the file again.');
    total += a.dataUrl ? Buffer.byteLength(a.dataUrl) : Buffer.byteLength(a.text || '');
    if (total > 16 * 1024 * 1024) throw Error('The combined attachments are too large. Send fewer files.');
    return { id: a.id, name: a.name, size: a.size, mime: a.mime, text: a.text, dataUrl: a.dataUrl };
  });
}
