import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Eye, File, FileCode2, FileText, Image as ImageIcon, Loader2, Play, Sheet } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { GeneratedArtifact } from './types';
import './generated-files.css';

interface GeneratedFilesProps { goalId: string; files: GeneratedArtifact[] }
interface Preview { file: GeneratedArtifact; loading: boolean; text?: string; url?: string; error?: string }
type FileKind = 'image' | 'audio' | 'pdf' | 'csv' | 'html' | 'docx' | 'text';
const PdfPreview = lazy(() => import('./PdfPreview'));

function kindOf(file: GeneratedArtifact): FileKind {
  const format = file.format.toLowerCase();
  if (file.mime.startsWith('image/')) return 'image';
  if (file.mime.startsWith('audio/')) return 'audio';
  if (format === 'pdf' || file.mime === 'application/pdf') return 'pdf';
  if (format === 'csv' || file.mime === 'text/csv') return 'csv';
  if (format === 'html' || file.mime === 'text/html') return 'html';
  if (format === 'docx') return 'docx';
  return 'text';
}

function fileSize(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function FileIcon({ file }: { file: GeneratedArtifact }) {
  const kind = kindOf(file);
  let Icon = FileText;
  if (kind === 'image') Icon = ImageIcon;
  if (kind === 'audio') Icon = Play;
  if (kind === 'csv') Icon = Sheet;
  if (kind === 'html' || ['json', 'js', 'ts', 'css', 'py', 'xml'].includes(file.format)) Icon = FileCode2;
  if (!file.mime) Icon = File;
  return <Icon size={23} aria-hidden="true" />;
}

function previewUrl(dataUrl: string, kind: FileKind): string {
  const match = /^data:([^;,]+);base64,([\s\S]*)$/.exec(dataUrl);
  const mime = match?.[1].toLowerCase();
  const allowed = mime && ((kind === 'pdf' && mime === 'application/pdf') || (kind === 'image' && mime.startsWith('image/')) || (kind === 'audio' && mime.startsWith('audio/')));
  if (!match || !allowed) throw new Error('This file did not return a supported preview. You can still download it.');
  const bytes = Uint8Array.from(atob(match[2]), character => character.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes], { type: mime }));
}

function csvRows(text: string): { rows: string[][]; clipped: boolean } {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let clipped = false;
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (character === '"') {
      if (quoted && text[index + 1] === '"') { field += '"'; index++; }
      else quoted = !quoted;
    } else if (character === ',' && !quoted) {
      row.push(field); field = '';
    } else if ((character === '\n' || character === '\r') && !quoted) {
      if (character === '\r' && text[index + 1] === '\n') index++;
      row.push(field); rows.push(row); row = []; field = '';
      if (rows.length === 201 && index < text.length - 1) { clipped = true; break; }
    } else field += character;
  }
  if (!clipped && (field || row.length)) rows.push([...row, field]);
  return { rows: rows.map(cells => cells.slice(0, 40)), clipped: clipped || rows.some(cells => cells.length > 40) };
}

function CsvPreview({ text }: { text: string }) {
  const { rows, clipped } = csvRows(text.replace(/^\uFEFF/, ''));
  if (!rows.length) return <p className="master-file-notice">This CSV file is empty.</p>;
  return <>
    <div className="master-file-table-scroll" tabIndex={0} role="region" aria-label="CSV data">
      <table><thead><tr>{rows[0].map((cell, index) => <th scope="col" key={index}>{cell || `Column ${index + 1}`}</th>)}</tr></thead>
        <tbody>{rows.slice(1).map((row, index) => <tr key={index}>{row.map((cell, column) => <td key={column}>{cell}</td>)}</tr>)}</tbody>
      </table>
    </div>
    {clipped && <p className="master-file-notice">Showing up to 200 data rows and 40 columns. Download the file for all data.</p>}
  </>;
}

const htmlPolicy = "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'";

function staticHtml(text: string): string {
  // Template contents stay inert while navigation and active elements are removed.
  const template = document.createElement('template');
  template.innerHTML = text;
  template.content.querySelectorAll('script,meta,base,link,iframe,frame,frameset,object,embed,portal,template,noscript').forEach(element => element.remove());
  template.content.querySelectorAll('*').forEach(element => {
    for (const attribute of [...element.attributes]) {
      const name = attribute.name.toLowerCase();
      if (name.startsWith('on') || ['href', 'xlink:href', 'action', 'formaction', 'target', 'formtarget', 'srcdoc', 'srcset', 'autofocus', 'autoplay', 'contenteditable', 'download', 'ping'].includes(name)) element.removeAttribute(attribute.name);
      if (['src', 'poster', 'background'].includes(name) && !/^data:(image|audio|video)\//i.test(attribute.value)) element.removeAttribute(attribute.name);
    }
    if (['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(element.tagName)) element.setAttribute('disabled', '');
  });
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${htmlPolicy}">${template.innerHTML}`;
}

function HtmlPreview({ text, name }: { text: string; name: string }) {
  const content = useMemo(() => staticHtml(text), [text]);
  return <><iframe className="master-file-frame master-file-html" sandbox="" referrerPolicy="no-referrer" title={`HTML preview: ${name}`} srcDoc={content} /><p className="master-file-notice">Read-only preview. Links and forms are disabled.</p></>;
}

function PreviewContent({ preview }: { preview: Preview }) {
  const [mediaError, setMediaError] = useState('');
  const kind = kindOf(preview.file);
  if (preview.loading) return <div className="master-file-loading" role="status"><Loader2 size={20} className="master-spin" aria-hidden="true" />Opening preview…</div>;
  if (preview.error || mediaError) return <p className="master-file-notice" role="alert">{preview.error || mediaError}</p>;
  if (kind === 'image' && preview.url) return <img className="master-file-image" src={preview.url} alt={preview.file.name} onError={() => setMediaError('This image could not be displayed. Download it to open in an image viewer.')} />;
  if (kind === 'audio' && preview.url) return <div className="master-file-audio"><Play size={36} aria-hidden="true" /><audio controls preload="metadata" src={preview.url} aria-label={preview.file.name} onError={() => setMediaError('This audio could not be played. Download it to open in an audio player.')} /></div>;
  if (kind === 'pdf' && preview.url) return <Suspense fallback={<p className="master-file-loading" role="status">Opening PDF…</p>}><PdfPreview url={preview.url} name={preview.file.name} /></Suspense>;
  if (preview.text !== undefined) {
    if (kind === 'csv') return <CsvPreview text={preview.text} />;
    if (kind === 'html') return <HtmlPreview text={preview.text} name={preview.file.name} />;
    const text = preview.text.slice(0, 200000);
    return <>{kind === 'docx' && <p className="master-file-notice">Text preview. Download the Word file to see its page layout.</p>}<pre className="master-file-text">{text || 'This file is empty.'}</pre>{preview.text.length > text.length && <p className="master-file-notice">Showing the first 200,000 characters. Download the file for the complete content.</p>}</>;
  }
  return <p className="master-file-notice">A preview is not available for this format. Download the file to open it.</p>;
}

function GoalGeneratedFiles({ goalId, files }: GeneratedFilesProps) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [downloads, setDownloads] = useState<string[]>([]);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const request = useRef(0);
  const alive = useRef(true);
  const objectUrl = useRef<string>();
  const previewTrigger = useRef<HTMLButtonElement | null>(null);
  const pendingDownloads = useRef(new Set<string>());

  function releasePreview() {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = undefined;
  }

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; releasePreview(); };
  }, []);

  function closePreview() {
    request.current++;
    releasePreview();
    setPreview(null);
  }

  async function openPreview(file: GeneratedArtifact, trigger: HTMLButtonElement) {
    const current = ++request.current;
    previewTrigger.current = trigger;
    releasePreview();
    setNotice(null);
    setPreview({ file, loading: true });
    try {
      const result = await window.master.previewArtifact(goalId, file.id);
      if (!alive.current || current !== request.current) return;
      const url = result.dataUrl ? previewUrl(result.dataUrl, kindOf(result.artifact)) : undefined;
      objectUrl.current = url;
      setPreview({ file: result.artifact, loading: false, text: result.text, url });
    } catch (error) {
      if (alive.current && current === request.current) setPreview({ file, loading: false, error: error instanceof Error ? error.message : 'This preview could not be opened. Please try again.' });
    }
  }

  async function download(file: GeneratedArtifact) {
    if (pendingDownloads.current.has(file.id)) return;
    pendingDownloads.current.add(file.id);
    setDownloads([...pendingDownloads.current]);
    setNotice(null);
    try {
      const path = await window.master.downloadArtifact(goalId, file.id);
      if (alive.current) setNotice({ text: path ? `Saved ${file.name}.` : `Download canceled for ${file.name}.` });
    } catch (error) {
      if (alive.current) setNotice({ text: error instanceof Error ? error.message : `Could not download ${file.name}. Please try again.`, error: true });
    } finally {
      pendingDownloads.current.delete(file.id);
      if (alive.current) setDownloads([...pendingDownloads.current]);
    }
  }

  if (!files.length) return null;
  return <div className="master-generated-files">
    <ul className="master-file-list" aria-label="Generated files">{files.map(file => <li className="master-file-row" key={file.id}>
      <span className="master-file-icon"><FileIcon file={file} /></span>
      <div className="master-file-details"><strong title={file.name}>{file.name}</strong><small>{file.format.toUpperCase()} · {fileSize(file.size)}{file.previousId ? ' · Updated version' : ''}</small></div>
      <button type="button" className="master-file-action" aria-label={`Preview ${file.name}`} title={`Preview ${file.name}`} onClick={event => void openPreview(file, event.currentTarget)}><Eye size={18} aria-hidden="true" /></button>
      <button type="button" className="master-file-action master-file-download" aria-label={`Download ${file.name}`} title={`Download ${file.name}`} disabled={downloads.includes(file.id)} onClick={() => void download(file)}>{downloads.includes(file.id) ? <Loader2 size={18} className="master-spin" aria-hidden="true" /> : <Download size={18} aria-hidden="true" />}</button>
    </li>)}</ul>
    {notice && <p className={`master-file-status${notice.error ? ' is-error' : ''}`} role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
    <Dialog open={preview !== null} onOpenChange={open => { if (!open) closePreview(); }}><DialogContent className="master-file-preview" onCloseAutoFocus={event => { if (previewTrigger.current?.isConnected) { event.preventDefault(); previewTrigger.current.focus(); } }}>
      <div className="master-file-preview-heading"><DialogTitle>{preview?.file.name || 'File preview'}</DialogTitle><DialogDescription>{preview ? `${preview.file.format.toUpperCase()} · ${fileSize(preview.file.size)}` : 'Generated file'}</DialogDescription></div>
      <div className="master-file-preview-body" aria-busy={preview?.loading}>{preview && <PreviewContent key={`${preview.file.id}-${preview.loading}`} preview={preview} />}</div>
      <footer><span className="master-file-preview-status" role="status">{notice?.text}</span>{preview && <button type="button" className="master-primary" disabled={downloads.includes(preview.file.id)} onClick={() => void download(preview.file)}><Download size={16} aria-hidden="true" />{downloads.includes(preview.file.id) ? 'Saving…' : 'Download'}</button>}</footer>
    </DialogContent></Dialog>
  </div>;
}

export function GeneratedFiles(props: GeneratedFilesProps) {
  return <GoalGeneratedFiles key={props.goalId} {...props} />;
}
