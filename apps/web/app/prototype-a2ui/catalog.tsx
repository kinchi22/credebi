'use client';
/* PROTOTYPE - throwaway spike for #1402. Not production code. */
import { createComponentImplementation } from '@a2ui/react';
import { Catalog, MessageProcessor } from '@a2ui/web_core';
import { CommonSchemas } from '@a2ui/web_core/v1_0';
import { createContext, use } from 'react';
import { z } from 'zod3';

export const ACCOUNTS: Record<string, string> = { cash: '현금', card: '신용카드', bank: '우리은행', food: '식비' };
export const Books = createContext<Record<string, number>>({});

const Stack = createComponentImplementation(
  { name: 'Stack', schema: z.object({ children: CommonSchemas.ChildList }).strict() },
  ({ props, buildChild }) => (
    <div className="flex flex-col gap-3">
      {(props.children as unknown as readonly (string | { id: string; basePath?: string })[]).map((c) =>
        typeof c === 'string' ? <div key={c}>{buildChild(c)}</div> : <div key={c.id}>{buildChild(c.id, c.basePath)}</div>,
      )}
    </div>
  ),
);
const Say = createComponentImplementation(
  { name: 'Say', schema: z.object({ text: CommonSchemas.DynamicString }).strict() },
  ({ props }) => <p>{props.text}</p>,
);
const AccountChoice = createComponentImplementation(
  {
    name: 'AccountChoice',
    schema: z
      .object({
        label: CommonSchemas.DynamicString,
        options: z.array(z.string()).min(2).max(6),
        value: CommonSchemas.DynamicString,
        onChoose: CommonSchemas.Action,
      })
      .strict(),
  },
  ({ props }) => (
    <fieldset className="flex flex-wrap gap-2">
      <legend>{props.label}</legend>
      {props.options.map((id) =>
        ACCOUNTS[id] === undefined ? null : (
          <label key={id} className="flex min-h-9 items-center gap-2 rounded-control border border-border px-3">
            <input type="radio" name="account" checked={props.value === id} onChange={() => props.setValue(id)} />
            {ACCOUNTS[id]}
          </label>
        ),
      )}
      <button type="button" className="rounded-control border border-border px-3" onClick={() => { void props.onChoose(); }}>
        Choose
      </button>
    </fieldset>
  ),
);
function Rows({ ids }: { ids: readonly string[] }) {
  const books = use(Books);
  return (
    <table>
      <caption>Income statement (figures from the server)</caption>
      <tbody>
        {ids.map((id) => (
          <tr key={id}>
            <th scope="row">{ACCOUNTS[id] ?? 'unknown account'}</th>
            <td>{books[id]?.toLocaleString() ?? '-'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
const IncomeStatement = createComponentImplementation(
  { name: 'IncomeStatement', schema: z.object({ accounts: z.array(z.string()) }).strict() },
  ({ props }) => <Rows ids={props.accounts} />,
);
export const CATALOG_ID = 'https://credebi.invalid/catalog/prototype';
export const catalog: any = new Catalog(CATALOG_ID, [Stack, Say, AccountChoice, IncomeStatement] as never[], []).copyWith({ protocolVersion: '1.0' });
export const newProcessor = () => new MessageProcessor<any>([catalog]);
