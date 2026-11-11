import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { ArrowUp, ChevronDown, Expand, Loader2, Paperclip, ShieldCheck, Shrink } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { AttachmentList } from './media';
import { useMaster } from './context';
import type { ApprovalMode, Attachment } from './types';

const approvalModes: { value: ApprovalMode; label: string; description: string }[] = [
  { value: 'ask', label: 'Ask for approval', description: 'Review the approach, new sites and browser interactions.' },
  { value: 'auto', label: 'Approve for me', description: 'Run routine work. Ask before actions detected as sensitive.' },
  { value: 'full', label: 'Full access', description: 'Run supported actions without approval prompts. Site rules and manual sign-in still apply.' },
];
const accept = '.png,.jpg,.jpeg,.webp,.pdf,.docx,.txt,.md,.csv,.tsv,.json,.log,.xml,.html,.css,.js,.ts,.tsx,.py,.yaml,.yml';

export default function Composer({ text, setText, files, setFiles, input, sending, disabled, placeholder, submit, chooseAI }: { text: string; setText: (value: string) => void; files: Attachment[]; setFiles: (files: Attachment[]) => void; input: RefObject<HTMLTextAreaElement>; sending: boolean; disabled: boolean; placeholder: string; submit: (event?: FormEvent) => Promise<void>; chooseAI: () => void }) {
  const { state, perform } = useMaster();
  const picker = useRef<HTMLInputElement>(null);
  const [large, setLarge] = useState(false);
  const autoHeight = useRef('');
  const manuallySized = useRef(false);
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const readingRef = useRef(false);
  const scope = state.id;
  const scopeRef = useRef(scope); scopeRef.current = scope;
  useEffect(() => {
    const field = input.current;
    if (!field) return;
    // Chromium writes a native resize into the inline height. Preserve that
    // choice instead of replacing it with the automatic height on every key.
    if (autoHeight.current && field.style.height !== autoHeight.current) manuallySized.current = true;
    if (manuallySized.current) return;
    field.style.height = 'auto';
    field.style.height = `${Math.min(large ? 320 : 160, Math.max(large ? 180 : 42, field.scrollHeight))}px`;
    autoHeight.current = field.style.height;
  }, [text, large, input]);
  function toggleSize() {
    manuallySized.current = false;
    autoHeight.current = '';
    setLarge(previous => !previous);
  }
  async function attach(selected: File[]) {
    if (readingRef.current || disabled) return;
    setError('');
    if (files.length + selected.length > 4) { setError('Attach up to four files per message.'); return; }
    readingRef.current = true; setReading(true);
    try {
      const added: Attachment[] = [];
      for (const file of selected) {
        if (file.size > 10 * 1024 * 1024) throw Error(`${file.name} is too large. Files can be up to 10 MB; images up to 4 MB.`);
        added.push(await window.master.prepareAttachment(file.name, new Uint8Array(await file.arrayBuffer())));
      }
      if (scopeRef.current === scope) setFiles([...files, ...added]);
    } catch (error) { setError(error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': Error: /, '') : 'Could not read that file.'); }
    finally { readingRef.current = false; setReading(false); if (picker.current) picker.current.value = ''; }
  }
  const mode = state.policy?.approvalMode || 'auto';
  return <div className={`master-input-area ${dragging ? 'is-dragging' : ''}`} onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragging(true); } }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false); }} onDrop={e => { e.preventDefault(); setDragging(false); void attach(Array.from(e.dataTransfer.files)); }}>
    {files.length > 0 && <AttachmentList files={files} remove={reading || sending ? undefined : id => setFiles(files.filter(file => file.id !== id))} />}
    <form className="master-composer" onSubmit={e => { e.preventDefault(); if (!reading) void submit(e); }} aria-busy={sending || reading}>
      <input ref={picker} hidden type="file" accept={accept} multiple onChange={e => void attach(Array.from(e.target.files || []))} />
      <button type="button" className="master-attach-button" aria-label="Attach files" title="Attach images, PDF, Word or text files" disabled={reading || sending || disabled} onClick={() => picker.current?.click()}>{reading ? <Loader2 size={18} className="master-spin" /> : <Paperclip size={18} />}</button>
      <textarea ref={input} aria-label="Tell Master your goal" placeholder={placeholder} value={text} maxLength={12000} rows={1} onChange={e => setText(e.target.value)} onPaste={e => { const pasted = Array.from(e.clipboardData.files); if (pasted.length) { e.preventDefault(); void attach(pasted); } }} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (!reading) void submit(); } }} />
      <button type="button" className="master-expand-input" aria-label={large ? 'Shrink input' : 'Expand input'} aria-pressed={large} onClick={toggleSize}>{large ? <Shrink size={15} /> : <Expand size={15} />}</button>
      <button type="submit" className="master-send" aria-label="Send to Master" disabled={(!text.trim() && !files.length) || sending || reading || disabled}>{sending ? <Loader2 size={18} className="master-spin" /> : <ArrowUp size={19} />}</button>
    </form>
    {(error || reading || dragging) && <p className={error ? 'master-error' : 'master-file-status'} role={error ? 'alert' : 'status'}>{error || (reading ? 'Reading your files…' : 'Drop files to attach them')}</p>}
    <div className="master-composer-options"><DropdownMenu><DropdownMenuTrigger asChild><button type="button" className={`master-approval-mode mode-${mode}`} aria-label="Approval options"><ShieldCheck size={15} />{approvalModes.find(option => option.value === mode)?.label}<ChevronDown size={12} /></button></DropdownMenuTrigger><DropdownMenuContent className="master-approval-menu" side="top" align="start"><DropdownMenuLabel>How should Master’s actions be approved?</DropdownMenuLabel><DropdownMenuRadioGroup value={mode} onValueChange={value => void perform(() => window.master.setApprovalMode(value as ApprovalMode))}>{approvalModes.map(option => <DropdownMenuRadioItem key={option.value} value={option.value}><span><strong>{option.label}</strong><small>{option.description}</small></span></DropdownMenuRadioItem>)}</DropdownMenuRadioGroup></DropdownMenuContent></DropdownMenu><button type="button" className="master-model-trigger" title="Choose AI provider and model" onClick={chooseAI}>{state.connection}<ChevronDown size={12} /></button></div>
  </div>;
}
