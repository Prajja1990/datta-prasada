import React, { type ReactNode } from 'react';

const subscribe = () => () => {};
function useInteractive() {
  return React.useSyncExternalStore(subscribe, () => true, () => false);
}

export function StoreFrame({ header, footer, children }: { header?: ReactNode; footer?: ReactNode; children: ReactNode }) {
  const interactive = useInteractive();
  return <div className="min-h-screen flex flex-col bg-mandala-pattern">
    {interactive ? header : <div aria-hidden="true" className="h-[107px] bg-white border-b border-gold-200">
      <div className="h-[26px] bg-temple-900" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
        <div className="w-20 h-14 rounded-2xl bg-stone-100" />
      </div>
    </div>}
    <main className="flex-1">{children}</main>
    {interactive && footer}
  </div>;
}

export function MenuFrame({ copy, rating, search, children }: {
  copy: { title: string; subtitle: string }; rating?: ReactNode; search?: ReactNode; children?: ReactNode;
}) {
  const interactive = useInteractive();
  return <div className="min-h-svh max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 pb-32">
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-gold-200/60 pb-6">
      <div>
        <h1 className="font-serif font-black text-3xl sm:text-4xl text-temple-900">{copy.title}</h1>
        <p className="text-stone-500 text-sm mt-1 font-[system-ui]">{copy.subtitle}</p>
        <div className="min-h-[50px]">{interactive && rating}</div>
      </div>
      {interactive ? search : <div aria-hidden="true" className="h-11 md:w-80 rounded-xl border border-gold-300 bg-white" />}
    </div>
    {interactive && children}
  </div>;
}
