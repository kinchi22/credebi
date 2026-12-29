'use client';
/* PROTOTYPE - throwaway spike for #1402. */
import { A2uiSurface } from '@a2ui/react';
import { useEffect, useState } from 'react';
import { Books, CATALOG_ID, newProcessor } from './catalog';

const create = { version: '1.0', createSurface: { surfaceId: 's', catalogId: CATALOG_ID } };
const comps = (components: unknown[]) => [create, { version: '1.0', updateComponents: { surfaceId: 's', components } }];
const CASES: Record<string, unknown[]> = {
  choice: [
    ...comps([
      { id: 'root', component: 'Stack', children: ['say', 'pick'] },
      { id: 'say', component: 'Say', text: '점심 9,000원, 무엇으로 결제했나요?' },
      { id: 'pick', component: 'AccountChoice', label: '결제 계정', options: ['cash', 'card', 'bank', 'evil'], value: { '@path': '/account' }, onChoose: { event: { name: 'choose_account', context: { account: { '@path': '/account' } } } } },
    ]),
    { version: '1.0', updateDataModel: { surfaceId: 's', path: '/', value: { account: 'card' } } },
  ],
  report: comps([
    { id: 'root', component: 'Stack', children: ['say', 'is'] },
    { id: 'say', component: 'Say', text: '이번 달 식비예요.' },
    { id: 'is', component: 'IncomeStatement', accounts: ['food'] },
  ]),
  inventedFigure: comps([{ id: 'root', component: 'IncomeStatement', accounts: ['food'], total: 999 }]),
  unknownComponent: comps([{ id: 'root', component: 'Html', html: '<img src=x onerror=alert(1)>' }]),
  markup: comps([{ id: 'root', component: 'Say', text: '<img src=x onerror=alert(1)>' }]),
  missingChild: comps([{ id: 'root', component: 'Stack', children: ['nope'] }]),
  tooFewOptions: comps([{ id: 'root', component: 'AccountChoice', label: 'x', options: ['cash'], value: 'cash', onChoose: { event: { name: 'choose_account', context: {} } } }]),
};
type Processor = ReturnType<typeof newProcessor>;

export function Prototype() {
  const [name, setName] = useState('choice');
  const [log, setLog] = useState<string[]>([]);
  const [processor, setProcessor] = useState<Processor | null>(null);
  useEffect(() => {
    const p = newProcessor();
    const lines: string[] = [];
    const note = (line: string) => { lines.push(line); setLog([...lines]); };
    p.onSurfaceCreated((s) => {
      s.onAction.subscribe((a: unknown) => { note(`ACTION ${JSON.stringify(a)}`); });
      s.onError.subscribe((e: unknown) => { note(`ERROR ${JSON.stringify(e)}`); });
    });
    try { p.processMessages(CASES[name] as Parameters<Processor['processMessages']>[0]); } catch (e) { note(`THROW ${String(e)}`); }
    setLog([...lines]);
    setProcessor(p);
    return () => { p.model.dispose(); };
  }, [name]);
  const surfaces = processor === null ? [] : [...processor.model.surfacesMap.values()];
  return (
    <main className="flex flex-col gap-4 p-6">
      <h1>PROTOTYPE A2UI</h1>
      <nav className="flex flex-wrap gap-2">
        {Object.keys(CASES).map((c) => <button key={c} type="button" aria-pressed={c === name} onClick={() => { setName(c); }}>{c}</button>)}
      </nav>
      <Books value={{ food: 182000 }}>
        <section aria-label="surface">{surfaces.map((s) => <A2uiSurface key={s.id} surface={s} />)}</section>
      </Books>
      <pre aria-label="log">{log.join('\n')}</pre>
    </main>
  );
}
