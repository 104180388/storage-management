import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

/**
 * Accessible native <dialog> modal following Modern Web Guidance:
 * - Uses showModal() for native inert page, focus containment, top layer, and Esc dismiss.
 * - Avoids redundant role="dialog" / aria-modal.
 * - Includes progressive light-dismiss fallback when `closedBy` is unsupported.
 */
export default function ModalDialog({
  open,
  onClose,
  title,
  size = 'md',
  closedBy = 'any',
  children,
}) {
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      const body = dialog.querySelector('.modal-body');
      if (body && !body.contains(document.activeElement)) {
        const target = body.querySelector(
          '[data-autofocus], input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled)'
        );
        if (target instanceof HTMLElement) {
          target.focus({ preventScroll: true });
        }
      }
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      if (open) onCloseRef.current?.();
    };

    const outside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const handlePointerDown = (e) => {
      if (closedBy === 'any' && !('closedBy' in HTMLDialogElement.prototype)) {
        pressedOutside = outside(e);
      }
    };
    const handlePointerUp = (e) => {
      if (closedBy === 'any' && !('closedBy' in HTMLDialogElement.prototype)) {
        if (pressedOutside && outside(e)) {
          dialog.close();
        }
        pressedOutside = false;
      }
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, [open, closedBy]);

  return (
    <dialog
      ref={dialogRef}
      className={`modal-dialog modal-${size}`}
      aria-labelledby={titleId}
      {...({ closedby: closedBy })}
    >
      {open && (
        <div className="modal-surface">
          <header className="modal-header">
            <h1 id={titleId} className="modal-title">
              {title}
            </h1>
            <button
              type="button"
              className="icon-btn"
              onClick={() => dialogRef.current?.close()}
              aria-label="Đóng hộp thoại"
            >
              <X size={18} />
            </button>
          </header>
          <div className="modal-body">{children}</div>
        </div>
      )}
    </dialog>
  );
}
