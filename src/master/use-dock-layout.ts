import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';

type Layout = { x: number; y: number; width: number; height?: number };
const storageKey = 'tabinet.master.layout.v1';
function read(): Layout | undefined {
  try { const value = JSON.parse(localStorage.getItem(storageKey) || 'null'); if (value && [value.x, value.y, value.width].every(Number.isFinite) && (value.height === undefined || Number.isFinite(value.height))) return value; } catch { /* Use the standard dock placement. */ }
}
export function useDockLayout(expanded: boolean) {
  const ref = useRef<HTMLElement>(null);
  const [layout, setLayout] = useState<Layout | undefined>(read);
  const gesture = useRef<{ pointer: number; mode: 'move' | 'resize'; x: number; y: number; initial: Layout }>();
  function bounded(value: Layout): Layout {
    const width = Math.max(Math.min(340, innerWidth - 16), Math.min(value.width, innerWidth - 16));
    const height = value.height === undefined ? undefined : Math.max(Math.min(240, innerHeight - 16), Math.min(value.height, innerHeight - 16));
    const actualHeight = expanded && height !== undefined ? height : Math.min(ref.current?.getBoundingClientRect().height || 240, innerHeight - 16);
    return { width, height, x: Math.max(8, Math.min(value.x, innerWidth - width - 8)), y: Math.max(8, Math.min(value.y, innerHeight - actualHeight - 8)) };
  }
  function update(value: Layout) { const next = bounded(value); setLayout(next); try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Moving remains available. */ } }
  useLayoutEffect(() => {
    const clamp = () => setLayout(previous => previous ? bounded(previous) : previous);
    clamp(); window.addEventListener('resize', clamp); return () => window.removeEventListener('resize', clamp);
    // Re-clamp after the dock's content grows or collapses.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expanded]);
  function start(event: PointerEvent<HTMLElement>, mode: 'move' | 'resize') {
    if (event.button !== 0 || gesture.current || !ref.current) return;
    event.preventDefault();
    const rect = ref.current.getBoundingClientRect();
    gesture.current = { pointer: event.pointerId, mode, x: event.clientX, y: event.clientY, initial: { x: rect.x, y: rect.y, width: rect.width, height: layout?.height } };
    if (mode === 'resize') gesture.current.initial.height = rect.height;
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent<HTMLElement>) {
    const active = gesture.current; if (!active || active.pointer !== event.pointerId) return;
    const dx = event.clientX - active.x, dy = event.clientY - active.y;
    update(active.mode === 'move' ? { ...active.initial, x: active.initial.x + dx, y: active.initial.y + dy } : { ...active.initial, width: active.initial.width + dx, height: active.initial.height! + dy });
  }
  function end(event: PointerEvent<HTMLElement>) { if (gesture.current?.pointer === event.pointerId) gesture.current = undefined; }
  const pointerHandlers = { onPointerMove: move, onPointerUp: end, onPointerCancel: end, onLostPointerCapture: end };
  const style: CSSProperties | undefined = layout ? { left: layout.x, top: layout.y, bottom: 'auto', transform: 'none', width: layout.width, height: expanded ? layout.height : undefined, maxHeight: `calc(100dvh - ${layout.y + 8}px)` } : undefined;
  return { ref, style, pointerHandlers, start, reset: () => { setLayout(undefined); localStorage.removeItem(storageKey); }, resize: (dw: number, dh: number) => { const rect = ref.current?.getBoundingClientRect(); if (rect) update({ x: rect.x, y: rect.y, width: rect.width + dw, height: rect.height + dh }); }, nudge: (dx: number, dy: number) => { const rect = ref.current?.getBoundingClientRect(); if (rect) update({ ...layout, x: rect.x + dx, y: rect.y + dy, width: rect.width }); } };
}
