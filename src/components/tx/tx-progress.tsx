"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, CircleAlert, ExternalLink, Loader2 } from "lucide-react";
import type { TxResult } from "@/domain/types";
import { shortHash } from "@/lib/format";
import { Button } from "@/components/ui/button";

export interface TxStep {
  label: string;
  run: () => Promise<TxResult<unknown> | void>;
}

export interface TxFlow {
  title: string;
  steps: TxStep[];
  successTitle: string;
  successMessage?: string;
  continueLabel?: string;
  onSuccess?: () => void;
}

type StepState = { status: "pending" | "running" | "done" | "error"; txHash?: string; url?: string; error?: string };

export function TxProgress({ flow, onClose }: { flow: TxFlow | null; onClose: () => void }) {
  const [states, setStates] = useState<StepState[]>([]);
  const [finished, setFinished] = useState(false);
  const running = useRef(false);

  const runFrom = useCallback(
    async (start: number) => {
      if (!flow || running.current) return;
      running.current = true;
      for (let i = start; i < flow.steps.length; i++) {
        setStates((s) => s.map((st, j) => (j === i ? { status: "running" } : st)));
        try {
          const result = await flow.steps[i].run();
          setStates((s) =>
            s.map((st, j) =>
              j === i ? { status: "done", txHash: result?.txHash, url: result?.explorerUrl } : st,
            ),
          );
        } catch (error) {
          setStates((s) => s.map((st, j) => (j === i ? { status: "error", error: (error as Error).message } : st)));
          running.current = false;
          return;
        }
      }
      running.current = false;
      setFinished(true);
    },
    [flow],
  );

  useEffect(() => {
    if (!flow) return;
    setStates(flow.steps.map(() => ({ status: "pending" })));
    setFinished(false);
    const timer = setTimeout(() => void runFrom(0), 50);
    return () => clearTimeout(timer);
  }, [flow, runFrom]);

  if (!flow) return null;

  const failedAt = states.findIndex((s) => s.status === "error");

  return (
    <div className="absolute inset-0 z-[1000] flex items-end bg-black/40">
      <div className="w-full rounded-t-sheet bg-surface px-5 pt-6 pb-6 shadow-sheet">
        <h2 className="text-[22px] font-bold">{finished ? flow.successTitle : flow.title}</h2>
        {finished && flow.successMessage && <p className="mt-1 text-ink-muted">{flow.successMessage}</p>}

        <ol className="mt-5 flex flex-col gap-3">
          {flow.steps.map((step, i) => {
            const state = states[i] ?? { status: "pending" };
            return (
              <li key={step.label} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center">
                  {state.status === "running" && <Loader2 size={20} className="animate-spin text-action" />}
                  {state.status === "done" && (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-action text-white">
                      <Check size={15} strokeWidth={3} />
                    </span>
                  )}
                  {state.status === "error" && <CircleAlert size={22} className="text-error" />}
                  {state.status === "pending" && <span className="h-5 w-5 rounded-full border-2 border-line" />}
                </span>
                <div className="flex flex-col">
                  <span className={state.status === "pending" ? "text-ink-muted" : "text-ink"}>{step.label}</span>
                  {state.url && state.txHash && (
                    <a href={state.url} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-mono text-xs text-action">
                      tx {shortHash(state.txHash)} <ExternalLink size={11} />
                    </a>
                  )}
                  {state.error && <span className="text-sm text-error">{state.error}</span>}
                </div>
              </li>
            );
          })}
        </ol>

        <div className="mt-6 flex flex-col gap-2">
          {finished && (
            <Button
              onClick={() => {
                flow.onSuccess?.();
                onClose();
              }}
            >
              {flow.continueLabel ?? "Continuar"}
            </Button>
          )}
          {failedAt >= 0 && (
            <>
              <Button onClick={() => void runFrom(failedAt)}>Reintentar</Button>
              <Button variant="ghost" onClick={onClose}>
                Cerrar
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
