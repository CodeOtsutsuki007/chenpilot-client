import React, { useEffect, useRef, useId } from "react";
import { pushFocus, popFocus } from "@/lib/focusManager";

export type ModalSize = "sm" | "md" | "lg" | "xl";

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  ariaLabel?: string;
  className?: string;
  titleClassName?: string;
  /** Panel width preset; defaults to "md" (max-w-lg). */
  size?: ModalSize;
  /** Optional confirm action. When provided, Cancel/confirm buttons render in a footer. */
  onConfirm?: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Style the confirm button as destructive. */
  danger?: boolean;
  confirmDisabled?: boolean;
  children: React.ReactNode;
}

const SIZE_CLASSES: Record<ModalSize, string> = {
  sm: "max-w-sm",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
};

/**
 * Stack of currently open modal ids, in open order. The topmost entry owns
 * document-level Escape handling so a nested dialog never lets an ancestor
 * also close on the same keystroke.
 */
const openModalStack: symbol[] = [];

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  ariaLabel,
  className,
  titleClassName,
  size = "md",
  onConfirm,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = false,
  confirmDisabled = false,
  children,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const modalIdRef = useRef<symbol>(Symbol("modal"));

  // Focus Management & Restoration.
  //
  // `pushFocus` records the element that had focus when this dialog opened —
  // for a nested dialog that is the exact trigger inside the parent dialog.
  // The effect cleanup pops the stack both when `isOpen` flips to false AND
  // when the component unmounts while still open (conditional rendering), so
  // focus always returns to the trigger instead of being dropped on <body>.
  useEffect(() => {
    if (!isOpen) return;

    pushFocus();
    openModalStack.push(modalIdRef.current);

    // Focus first focusable element inside modal, or the container itself
    const focusableElements = getFocusableElements();
    if (focusableElements.length > 0) {
      focusableElements[0].focus();
    } else {
      modalRef.current?.focus();
    }

    return () => {
      const index = openModalStack.lastIndexOf(modalIdRef.current);
      if (index !== -1) openModalStack.splice(index, 1);
      popFocus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Document-level Escape: covers keystrokes dispatched outside the dialog
  // subtree (e.g. when focus sits on <body>) while the modal-trap onKeyDown
  // below handles in-dialog keys. Only the topmost open modal responds, so a
  // nested dialog never double-closes its ancestors.
  useEffect(() => {
    if (!isOpen) return;

    const handleDocumentKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (openModalStack[openModalStack.length - 1] !== modalIdRef.current) return;
      event.preventDefault();
      onClose();
    };

    document.addEventListener("keydown", handleDocumentKeyDown);
    return () => document.removeEventListener("keydown", handleDocumentKeyDown);
  }, [isOpen, onClose]);

  // Helper to query focusable elements inside modal
  const getFocusableElements = (): HTMLElement[] => {
    if (!modalRef.current) return [];
    return Array.from(
      modalRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    );
  };

  // Keyboard Navigation: Focus Trapping & Escape Key Handling
  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    // A nested dialog already handled this keystroke (it called preventDefault);
    // ancestor dialogs must not also close or re-trap on the same event.
    if (event.defaultPrevented) return;

    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }

    if (event.key === "Tab") {
      const focusables = getFocusableElements();
      if (focusables.length === 0) {
        event.preventDefault();
        return;
      }

      const firstElement = focusables[0];
      const lastElement = focusables[focusables.length - 1];

      if (event.shiftKey) {
        // Shift + Tab: Wrap from first to last
        if (document.activeElement === firstElement) {
          event.preventDefault();
          lastElement.focus();
        }
      } else {
        // Tab: Wrap from last to first
        if (document.activeElement === lastElement) {
          event.preventDefault();
          firstElement.focus();
        }
      }
    }
  };

  // Backdrop Click Handler
  const handleBackdropClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={handleBackdropClick}
      data-testid="modal-backdrop"
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={!title ? ariaLabel : undefined}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className={`relative w-full ${SIZE_CLASSES[size]} rounded-lg border border-gray-200 bg-white p-6 text-gray-900 shadow-xl focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 ${className ?? ''}`}
      >
        {title && (
          <h2 id={titleId} className={`text-xl font-semibold text-gray-900 mb-4 dark:text-white ${titleClassName ?? ''}`}>
            {title}
          </h2>
        )}
        {children}
        {onConfirm && (
          <div className="mt-6 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-purple-500 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-800"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={confirmDisabled}
              className={`rounded-lg px-4 py-2 text-sm font-medium text-white focus:outline-none focus:ring-2 focus:ring-purple-500 disabled:opacity-50 ${
                danger ? "bg-red-600 hover:bg-red-700" : "bg-purple-600 hover:bg-purple-700"
              }`}
            >
              {confirmLabel}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
