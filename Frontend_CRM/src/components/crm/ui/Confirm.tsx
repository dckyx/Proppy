/**
 * Potwierdzenia w panelu: zamiast window.confirm.
 *
 *   const confirm = useConfirm();
 *   if (!(await confirm({ title: "Usunąć umowę?", danger: true }))) return;
 *
 * Provider montuje jedno okno (Modal) i rozwiązuje obietnicę po wyborze.
 */
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Modal } from "./Modal";
import { buttonClass } from "./buttons";

export type ConfirmOptions = {
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Czerwony przycisk potwierdzenia (usuwanie, akcje nieodwracalne). */
  danger?: boolean;
};

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error("useConfirm poza ConfirmProvider");
  return ctx;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((value: boolean) => void) | null>(null);

  const confirm = useCallback<ConfirmFn>((options) => {
    // Nowe pytanie, gdy poprzednie wisi: poprzednie traktujemy jak „nie”.
    resolver.current?.(false);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
      setState(options);
    });
  }, []);

  const answer = useCallback((value: boolean) => {
    resolver.current?.(value);
    resolver.current = null;
    setState(null);
  }, []);

  const value = useMemo(() => confirm, [confirm]);

  return (
    <ConfirmContext.Provider value={value}>
      {children}
      {state ? (
        <Modal
          size="sm"
          title={state.title}
          onClose={() => answer(false)}
          footer={
            <>
              <button
                type="button"
                onClick={() => answer(false)}
                className={buttonClass("ghost")}
              >
                {state.cancelLabel ?? "Anuluj"}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => answer(true)}
                className={buttonClass(state.danger ? "danger" : "primary")}
              >
                {state.confirmLabel ?? "Potwierdź"}
              </button>
            </>
          }
        >
          {state.description ? (
            <p className="text-sm text-foreground/70">{state.description}</p>
          ) : null}
        </Modal>
      ) : null}
    </ConfirmContext.Provider>
  );
}
