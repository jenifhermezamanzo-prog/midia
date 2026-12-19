'use client';

import { createContext, useCallback, useContext, useState } from 'react';
import type { Activity } from '@/lib/types';
import { blankActivity } from '@/lib/store/seed';
import { useData } from './DataProvider';
import { ActivityEditor } from './ActivityEditor';
import { CaptureSheet } from './CaptureSheet';
import { PlanSheet, RelaxSheet } from './PlanSheets';

interface UICtx {
  openCapture: (text?: string) => void;
  openEditor: (a?: Activity, defaults?: Partial<Activity>) => void;
  openPlan: (date: string) => void;
  openRelax: () => void;
}

const Ctx = createContext<UICtx | null>(null);

export function useUI() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useUI fuera de UIProvider');
  return c;
}

type Open =
  | { kind: 'capture'; text?: string }
  | { kind: 'editor'; activity: Activity; isNew: boolean }
  | { kind: 'plan'; date: string }
  | { kind: 'relax' }
  | null;

export function UIProvider({ children }: { children: React.ReactNode }) {
  const { today } = useData();
  const [open, setOpen] = useState<Open>(null);
  const close = useCallback(() => setOpen(null), []);

  const value: UICtx = {
    openCapture: (text) => setOpen({ kind: 'capture', text }),
    openEditor: (a, defaults) =>
      setOpen(a ? { kind: 'editor', activity: a, isNew: false } : { kind: 'editor', activity: blankActivity({ date: today, ...defaults }), isNew: true }),
    openPlan: (date) => setOpen({ kind: 'plan', date }),
    openRelax: () => setOpen({ kind: 'relax' }),
  };

  return (
    <Ctx.Provider value={value}>
      {children}
      {open?.kind === 'capture' && (
        <CaptureSheet
          initialText={open.text}
          onClose={close}
          onManual={() => setOpen({ kind: 'editor', activity: blankActivity({ date: today }), isNew: true })}
        />
      )}
      {open?.kind === 'editor' && <ActivityEditor initial={open.activity} isNew={open.isNew} onClose={close} />}
      {open?.kind === 'plan' && <PlanSheet date={open.date} onClose={close} />}
      {open?.kind === 'relax' && <RelaxSheet onClose={close} />}
    </Ctx.Provider>
  );
}
