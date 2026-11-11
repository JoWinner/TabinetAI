import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, PDFFont, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from 'docx';
import type { Settings } from '../../src/mission/types';
import { generateMedia, type MediaFormat } from './media-generation';

export const artifactMime = {
  pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  csv: 'text/csv', tsv: 'text/tab-separated-values', json: 'application/json', txt: 'text/plain', md: 'text/markdown',
  html: 'text/html', svg: 'image/svg+xml', png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp', mp3: 'audio/mpeg', wav: 'audio/wav',
} as const;
export type ArtifactFormat = keyof typeof artifactMime;
export interface GeneratedArtifact {
  id: string; name: string; mime: string; size: number; createdAt: string; format: ArtifactFormat; previousId?: string;
}
export interface ArtifactSpec {
  name: string; format: ArtifactFormat; content?: string; rows?: unknown[][]; prompt?: string; model?: string; voice?: string; previousId?: string;
}
type CreateOptions = { signal: AbortSignal; settings: Settings; previousId?: string };

function safeId(id: string) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(id)) throw Error('Invalid goal or generated file identifier.');
  return id;
}
function validateSpec(raw: unknown): ArtifactSpec {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Describe the file to create.');
  const input = raw as Record<string, unknown>;
  if (typeof input.format !== 'string' || !Object.prototype.hasOwnProperty.call(artifactMime, input.format)) throw Error('Choose a supported document, text, image or audio format.');
  const format = input.format as ArtifactFormat;
  if (typeof input.name !== 'string') throw Error('Give the file a name.');
  let name = input.name.trim().normalize('NFC');
  if (!name || name.length > 160 || /[<>:"/\\|?*\x00-\x1f]/.test(name) || /[. ]$/.test(name) || /^\./.test(name) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) throw Error('Use a file name without paths or reserved characters.');
  const extension = path.extname(name).toLowerCase();
  if (extension && extension !== `.${format}` && !(format === 'jpeg' && extension === '.jpg')) throw Error(`The file name extension must match ${format.toUpperCase()}.`);
  if (!extension) name += `.${format}`;
  const spec: ArtifactSpec = { name, format };
  for (const key of ['content', 'prompt', 'model', 'voice', 'previousId'] as const) {
    if (input[key] !== undefined) {
      if (typeof input[key] !== 'string') throw Error(`File ${key} must be text.`);
      spec[key] = input[key];
    }
  }
  if (input.rows !== undefined) {
    if (!Array.isArray(input.rows) || input.rows.some(row => !Array.isArray(row))) throw Error('Table rows must be arrays of cells.');
    // JSON serializability is the same storage contract used by generated specs.
    try { spec.rows = JSON.parse(JSON.stringify(input.rows)); } catch { throw Error('Table cells must contain serializable data.'); }
  }
  if (spec.previousId) safeId(spec.previousId);
  if (!['png', 'jpeg', 'webp', 'mp3', 'wav'].includes(format) && spec.content === undefined && !spec.rows?.length) throw Error('The AI must supply file content or table rows to create this file.');
  return spec;
}

export class ArtifactStore {
  private root: string;
  constructor(rootPath: string) { this.root = path.resolve(rootPath); }
  private goalPath(goalId: string) { return path.join(this.root, safeId(goalId)); }
  private filePath(goalId: string, id: string) { return path.join(this.goalPath(goalId), safeId(id)); }

  async create(goalId: string, rawSpec: unknown, opts: CreateOptions): Promise<GeneratedArtifact> {
    const goalPath = this.goalPath(goalId);
    const spec = validateSpec(rawSpec);
    const previousId = opts.previousId || spec.previousId;
    opts.signal.throwIfAborted();
    if (previousId) { await this.read(goalId, previousId); spec.previousId = previousId; }
    const bytes = await render(spec, opts);
    opts.signal.throwIfAborted();
    const artifact: GeneratedArtifact = { id: randomUUID(), name: spec.name, mime: artifactMime[spec.format], size: bytes.length, createdAt: new Date().toISOString(), format: spec.format, ...(previousId ? { previousId } : {}) };
    const temporary = path.join(goalPath, `.${artifact.id}.partial`);
    const destination = this.filePath(goalId, artifact.id);
    await mkdir(temporary, { recursive: true });
    let committed = false;
    try {
      await writeFile(path.join(temporary, 'data'), bytes, { flag: 'wx', signal: opts.signal });
      await writeFile(path.join(temporary, 'metadata.json'), JSON.stringify({ artifact, spec }), { flag: 'wx', signal: opts.signal });
      opts.signal.throwIfAborted();
      await rename(temporary, destination); committed = true;
      opts.signal.throwIfAborted();
      return artifact;
    } catch (error) {
      await rm(committed ? destination : temporary, { recursive: true, force: true });
      throw error;
    }
  }

  private async metadata(goalId: string, id: string): Promise<{ artifact: GeneratedArtifact; spec: ArtifactSpec }> {
    const raw = JSON.parse(await readFile(path.join(this.filePath(goalId, id), 'metadata.json'), 'utf8'));
    const spec = validateSpec(raw.spec);
    const artifact = raw.artifact as GeneratedArtifact;
    if (!artifact || artifact.id !== id || artifact.format !== spec.format || artifact.name !== spec.name || artifact.mime !== artifactMime[spec.format] || !Number.isSafeInteger(artifact.size) || artifact.size < 0 || !Number.isFinite(Date.parse(artifact.createdAt))) throw Error('Generated file metadata is invalid.');
    return { artifact, spec };
  }
  async read(goalId: string, id: string): Promise<{ artifact: GeneratedArtifact; bytes: Buffer }> {
    const { artifact } = await this.metadata(goalId, id);
    const bytes = await readFile(path.join(this.filePath(goalId, id), 'data'));
    if (bytes.length !== artifact.size) throw Error('The saved file is incomplete or was modified outside Tabinet.');
    return { artifact, bytes };
  }
  async readSpec(goalId: string, id: string): Promise<ArtifactSpec> { return (await this.metadata(goalId, id)).spec; }
  async list(goalId: string): Promise<GeneratedArtifact[]> {
    let names: string[];
    try { names = await readdir(this.goalPath(goalId)); } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []; throw error; }
    const artifacts: GeneratedArtifact[] = [];
    for (const id of names.filter(name => /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(name))) {
      const { artifact } = await this.read(goalId, id); artifacts.push(artifact);
    }
    return artifacts.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
  async removeGoal(goalId: string): Promise<void> { await rm(this.goalPath(goalId), { recursive: true, force: true }); }
}

function cellText(value: unknown): string { return value === null || value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value); }
function delimited(rows: unknown[][], separator: string) {
  return rows.map(row => row.map(value => {
    let text = cellText(value);
    // Spreadsheet applications may ignore whitespace before formula prefixes.
    if (typeof value === 'string' && (/^[\s\uFEFF]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text))) text = `'${text}`;
    return text.includes(separator) || /["\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }).join(separator)).join('\r\n') + '\r\n';
}
async function render(spec: ArtifactSpec, opts: CreateOptions): Promise<Buffer> {
  if (['png', 'jpeg', 'webp', 'mp3', 'wav'].includes(spec.format)) return generateMedia({ ...spec, format: spec.format as MediaFormat }, opts.settings, opts.signal);
  if (spec.format === 'pdf') return pdfDocument(spec, opts.signal);
  if (spec.format === 'docx') return wordDocument(spec, opts.signal);
  if (spec.format === 'csv' || spec.format === 'tsv') {
    if (!spec.rows) throw Error('CSV and TSV require structured rows so spreadsheet formula protection can be applied.');
    return Buffer.from(delimited(spec.rows, spec.format === 'csv' ? ',' : '\t'), 'utf8');
  }
  if (spec.format === 'json') {
    try { return Buffer.from(JSON.stringify(spec.content !== undefined ? JSON.parse(spec.content) : spec.rows, null, 2), 'utf8'); } catch { throw Error('The generated JSON is invalid. Ask the AI to repair it.'); }
  }
  const content = spec.content ?? spec.rows?.map(row => row.map(cellText).join('\t')).join('\n') ?? '';
  if (spec.format === 'svg' && !/^\s*(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(content)) throw Error('SVG content must contain an SVG document.');
  return Buffer.from(content, 'utf8');
}

type Block = { type: 'paragraph' | 'heading'; text: string; level?: number } | { type: 'table'; rows: string[][] };
function blocks(spec: ArtifactSpec): Block[] {
  const result: Block[] = [];
  const lines = (spec.content || '').replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (line.includes('|') && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) {
      const parse = (text: string) => text.trim().replace(/^\||\|$/g, '').split('|').map(value => value.trim());
      const rows = [parse(line)]; i++;
      while (i + 1 < lines.length && lines[i + 1].trim().includes('|')) rows.push(parse(lines[++i]));
      result.push({ type: 'table', rows }); continue;
    }
    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (heading) result.push({ type: 'heading', level: heading[1].length, text: heading[2] });
    else {
      let text = line;
      while (i + 1 < lines.length && lines[i + 1].trim() && !/^(#{1,6})\s/.test(lines[i + 1]) && !lines[i + 1].includes('|')) text += ` ${lines[++i].trim()}`;
      result.push({ type: 'paragraph', text });
    }
  }
  if (spec.rows?.length) result.push({ type: 'table', rows: spec.rows.map(row => row.map(cellText)) });
  return result;
}

async function wordDocument(spec: ArtifactSpec, signal: AbortSignal) {
  const children = blocks(spec).map(block => {
    if (block.type === 'table') return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: block.rows.map((row, index) => new TableRow({ tableHeader: index === 0, children: row.map(text => new TableCell({ margins: { top: 90, bottom: 90, left: 100, right: 100 }, children: [new Paragraph({ children: [new TextRun({ text, bold: index === 0 })] })] })) })) });
    return new Paragraph({ text: block.text, ...(block.type === 'heading' ? { heading: block.level === 1 ? HeadingLevel.HEADING_1 : block.level === 2 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3 } : {}), spacing: { after: 160 }, keepNext: block.type === 'heading' });
  });
  const doc = new Document({ creator: 'Tabinet', title: spec.name, styles: { default: { document: { run: { font: 'Arial', size: 22, color: '000000' }, paragraph: { spacing: { line: 276 } } } } }, sections: [{ properties: { page: { margin: { top: 900, bottom: 900, left: 1000, right: 1000 } } }, children }] });
  const bytes = await Packer.toBuffer(doc); signal.throwIfAborted(); return bytes;
}

async function availableFont(signal: AbortSignal): Promise<Buffer> {
  // Fixed, trusted font locations only. Generated content cannot choose local files.
  for (const location of [path.join(process.env.WINDIR || 'C:/Windows', 'Fonts', 'arial.ttf'), '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/System/Library/Fonts/Supplemental/Arial.ttf', '/Library/Fonts/Arial.ttf']) {
    try { return await readFile(location, { signal }); } catch (error) { signal.throwIfAborted(); if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  }
  throw Error('PDF generation needs Arial or DejaVu Sans installed for Unicode text. DOCX and text formats remain available.');
}
function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const result: string[] = []; let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && font.widthOfTextAtSize(next, size) > width) { result.push(line); line = ''; }
    if (font.widthOfTextAtSize(word, size) > width) {
      for (const character of word) {
        if (line && font.widthOfTextAtSize(line + character, size) > width) { result.push(line); line = ''; }
        line += character;
      }
    } else line = line ? `${line} ${word}` : word;
  }
  if (line || !result.length) result.push(line);
  return result;
}
async function pdfDocument(spec: ArtifactSpec, signal: AbortSignal) {
  const doc = await PDFDocument.create(); doc.registerFontkit(fontkit);
  const font = await doc.embedFont(await availableFont(signal), { subset: true });
  const supported = new Set(font.getCharacterSet());
  const contents = blocks(spec);
  const text = contents.map(block => block.type === 'table' ? block.rows.flat().join(' ') : block.text).join(' ');
  for (const character of text) if (!/\s/.test(character) && !supported.has(character.codePointAt(0)!)) throw Error(`The installed PDF font cannot display “${character}”. Use DOCX/text for this content or install a font that supports this language.`);
  const width = 595.28, height = 841.89, margin = 52, usable = width - 2 * margin;
  let page = doc.addPage([width, height]); let y = height - margin;
  const newPage = () => { page = doc.addPage([width, height]); y = height - margin; };
  const ensure = (space: number) => { signal.throwIfAborted(); if (y - space < margin) newPage(); };
  for (const block of contents) {
    if (block.type !== 'table') {
      const size = block.type === 'heading' ? (block.level === 1 ? 21 : 15) : 11;
      const lines = wrap(block.text, font, size, usable);
      ensure(Math.min(lines.length * size * 1.4 + 12, height - 2 * margin));
      for (const line of lines) { ensure(size * 1.4); y -= size * 1.4; page.drawText(line, { x: margin, y, size, font, color: rgb(0, 0, 0) }); }
      y -= 12; continue;
    }
    const columns = Math.max(...block.rows.map(row => row.length)); if (!columns) continue;
    const columnWidth = usable / columns, size = 10, leading = 14;
    for (let rowIndex = 0; rowIndex < block.rows.length; rowIndex++) {
      const row = block.rows[rowIndex];
      const cells = Array.from({ length: columns }, (_, column) => wrap(row[column] || '', font, size, Math.max(8, columnWidth - 12)));
      const lineCount = Math.max(...cells.map(cell => cell.length));
      for (let offset = 0; offset < lineCount;) {
        ensure(leading + 12);
        const count = Math.min(lineCount - offset, Math.max(1, Math.floor((y - margin - 12) / leading)));
        const rowHeight = count * leading + 12;
        for (let column = 0; column < columns; column++) {
          const x = margin + column * columnWidth;
          page.drawRectangle({ x, y: y - rowHeight, width: columnWidth, height: rowHeight, borderWidth: 0.5, borderColor: rgb(0.82, 0.82, 0.82), color: rowIndex === 0 ? rgb(0.94, 0.95, 0.96) : rgb(1, 1, 1) });
          cells[column].slice(offset, offset + count).forEach((line, lineIndex) => page.drawText(line, { x: x + 6, y: y - 6 - size - lineIndex * leading, font, size }));
        }
        y -= rowHeight; offset += count;
        if (offset < lineCount) newPage();
      }
    }
    y -= 14;
  }
  doc.setTitle(spec.name); doc.setCreator('Tabinet');
  signal.throwIfAborted(); const bytes = Buffer.from(await doc.save()); signal.throwIfAborted(); return bytes;
}
