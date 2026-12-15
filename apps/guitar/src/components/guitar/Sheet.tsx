'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Celluloid sheet: a card that rises from the bottom over the screen dimmed with
 * ink. Escape or a tap outside closes it, and focus goes back where it was.
 */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const [host, setHost] = useState<Element | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    setHost(document.querySelector('.gtr') ?? document.body);
    const back = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      back?.focus?.();
    };
  }, []);

  useEffect(() => {
    if (host) panel.current?.focus();
  }, [host]);

  if (!host) return null;
  return createPortal(
    <div className="fixed inset-0 z-50">
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default bg-[rgba(30,27,46,0.4)]"
      />
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="gtr-sheet-up absolute inset-x-0 bottom-0 mx-auto max-h-[92vh] max-w-2xl overflow-y-auto rounded-t-tile bg-gtr-card px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-2 text-gtr-ink focus:outline-none"
      >
        <div aria-hidden="true" className="mx-auto mb-3 h-1 w-9 rounded-full bg-gtr-rule" />
        <h2 className="font-display text-[22px] font-extrabold leading-tight">{title}</h2>
        {children}
      </div>
    </div>,
    host,
  );
}
