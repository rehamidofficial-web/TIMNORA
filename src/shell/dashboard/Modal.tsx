import { useEffect, useRef, type ReactNode } from 'react';

export default function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  // onClose dibuat ulang tiap render induk. Disimpan di ref agar efek fokus tidak jalan lagi
  // (kalau jalan lagi, fokus loncat ke kolom pertama dan pengguna tidak bisa mengetik).
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeRef.current();
    };
    document.addEventListener('keydown', onKey);
    const firstField = dialogRef.current?.querySelector<HTMLElement>(
      'input, textarea, select, button:not(.dash-modal-x)',
    );
    firstField?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, []);

  return (
    <div className="dash-overlay" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <div
        ref={dialogRef}
        className={wide ? 'dash-modal dash-modal-wide' : 'dash-modal'}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header className="dash-modal-head">
          <h2>{title}</h2>
          <button type="button" className="dash-modal-x" onClick={onClose} aria-label="Tutup">×</button>
        </header>
        {children}
      </div>
    </div>
  );
}
