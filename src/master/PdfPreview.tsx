import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = workerUrl;

export default function PdfPreview({ url, name }: { url: string; name: string }) {
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [width, setWidth] = useState(700);
  const [rendering, setRendering] = useState(true);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!host.current) return;
    const observer = new ResizeObserver(entries => setWidth(Math.max(200, Math.floor(entries[0].contentRect.width - 24))));
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    const loading = getDocument({ url, isEvalSupported: false, useSystemFonts: true });
    loading.promise.then(pdf => { if (active) setDocument(pdf); }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : 'This PDF could not be opened.');
    });
    return () => { active = false; void loading.destroy(); };
  }, [url]);

  useEffect(() => {
    if (!document || !canvas.current) return;
    const element = canvas.current;
    let active = true;
    let task: RenderTask | undefined;
    setRendering(true);
    setError('');
    setText('');
    async function render() {
      try {
        const page = await document!.getPage(pageNumber);
        if (!active) return;
        const original = page.getViewport({ scale: 1 });
        const scale = Math.min(width / original.width, 2);
        const viewport = page.getViewport({ scale });
        const outputScale = Math.min(window.devicePixelRatio || 1, 2);
        const context = element.getContext('2d');
        if (!context) throw new Error('The PDF drawing surface is unavailable.');
        element.width = Math.ceil(viewport.width * outputScale);
        element.height = Math.ceil(viewport.height * outputScale);
        element.style.width = `${viewport.width}px`;
        element.style.height = `${viewport.height}px`;
        task = page.render({ canvasContext: context, viewport, transform: [outputScale, 0, 0, outputScale, 0, 0] });
        await task.promise;
        const content = await page.getTextContent();
        if (active) {
          setText(content.items.map(item => 'str' in item ? item.str : '').join(' '));
          setRendering(false);
        }
      } catch (reason) {
        if (active) { setRendering(false); setError(reason instanceof Error ? reason.message : 'This PDF page could not be displayed.'); }
      }
    }
    void render();
    return () => { active = false; task?.cancel(); };
  }, [document, pageNumber, width]);

  return <div className="master-pdf-preview">
    <div className="master-pdf-toolbar">
      <button type="button" className="master-file-action" aria-label="Previous PDF page" title="Previous page" disabled={!document || pageNumber === 1} onClick={() => setPageNumber(number => number - 1)}><ChevronLeft size={18} aria-hidden="true" /></button>
      <span>{document ? `Page ${pageNumber} of ${document.numPages}` : 'Opening PDF…'}</span>
      <button type="button" className="master-file-action" aria-label="Next PDF page" title="Next page" disabled={!document || pageNumber === document.numPages} onClick={() => setPageNumber(number => number + 1)}><ChevronRight size={18} aria-hidden="true" /></button>
    </div>
    {error && <p className="master-file-notice" role="alert">{error}</p>}
    <div className="master-pdf-pages" ref={host} aria-busy={rendering && !error}>
      {rendering && !error && <p className="master-pdf-loading" role="status"><Loader2 className="master-spin" size={18} aria-hidden="true" />Rendering page {pageNumber}…</p>}
      <canvas ref={canvas} className="master-pdf-canvas" data-rendered={!rendering && !error} hidden={!document || !!error} role="img" aria-label={`Page ${pageNumber} of ${document?.numPages || 1}: ${name}`} />
      <p className="sr-only">{text}</p>
    </div>
  </div>;
}
