import { type Logger } from '@repo/core';
import { unstable_rethrow } from 'next/navigation';
import { createOnRequestError, type FailedRequest } from './request-error';

export const ENTRIES_PAGE = '/(app)/(signed-in)/entries/page';

export const ENTRY_SEARCH_PAGE = '/(app)/(signed-in)/entries/search/page';

export const INCOME_STATEMENT_PAGE = '/(app)/(signed-in)/income-statement/page';

export const BUDGET_PAGE = '/(app)/(signed-in)/budget/page';

export const BUDGET_PLAN_PAGE = '/(app)/(signed-in)/budget/plan/page';

export const ASSETS_AND_LIABILITIES_PAGE = '/(app)/(signed-in)/assets-and-liabilities/page';

export const ASSETS_AND_LIABILITIES_TREND_PAGE = '/(app)/(signed-in)/assets-and-liabilities/trend/page';

export type SectionRead<Data> = { readonly outcome: 'read'; readonly data: Data } | { readonly outcome: 'missed' };

export type ReadSection = <Data>(routePath: string, read: () => Promise<Data>) => Promise<SectionRead<Data>>;

type RequestHeaders = Pick<Headers, 'get'>;

const FORM_POSTS = ['multipart/form-data', 'application/x-www-form-urlencoded'];

function renderedFor(headers: RequestHeaders, routePath: string): [FailedRequest[1], FailedRequest[2]] {
  const fetchedAction = headers.get('next-action') !== null;
  const contentType = headers.get('content-type') ?? '';
  const action = fetchedAction || FORM_POSTS.some((posted) => contentType.startsWith(posted));
  const document = !fetchedAction && (headers.get('accept') ?? '').includes('text/html');
  return [
    { method: action ? 'POST' : 'GET' },
    {
      routePath,
      routeType: action ? 'action' : 'render',
      renderSource: document ? 'react-server-components' : 'react-server-components-payload',
    },
  ];
}

export function createReadSection(
  logger: () => Logger,
  settled: () => Promise<void>,
  requestHeaders: () => Promise<RequestHeaders>,
): ReadSection {
  return async (routePath, read) => {
    try {
      return { outcome: 'read', data: await read() };
    } catch (thrown) {
      unstable_rethrow(thrown);
      await createOnRequestError(logger(), settled)(thrown, ...renderedFor(await requestHeaders(), routePath));
      return { outcome: 'missed' };
    }
  };
}
