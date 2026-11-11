import { useState } from 'react';
import { FileText, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { Attachment } from './types';

export function ImagePreview({ src, label }: { src: string; label: string }) {
  const [open, setOpen] = useState(false);
  return <><button type="button" className="master-image-preview" onClick={() => setOpen(true)} aria-label={`View ${label}`}><img src={src} alt={label} loading="lazy" /></button><Dialog open={open} onOpenChange={setOpen}><DialogContent className="master-image-dialog"><DialogTitle>{label}</DialogTitle><DialogDescription>Image preview</DialogDescription><img src={src} alt={label} /></DialogContent></Dialog></>;
}

export function AttachmentList({ files, remove }: { files: Attachment[]; remove?: (id: string) => void }) {
  return <div className="master-attachments">{files.map(file => <figure key={file.id} className="master-attachment">{file.dataUrl ? <ImagePreview src={file.dataUrl} label={file.name} /> : <FileText size={22} aria-hidden="true" />}<figcaption title={file.name}><strong>{file.name}</strong><small>{Math.max(1, Math.round(file.size / 1024))} KB{file.text ? ' · text attached' : ''}</small></figcaption>{remove && <button type="button" aria-label={`Remove ${file.name}`} onClick={() => remove(file.id)}><X size={14} /></button>}</figure>)}</div>;
}
