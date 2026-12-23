import { describeError, type Logger } from '@repo/core';
import { unstable_rethrow } from 'next/navigation';
import { type SectionRead } from '../components/held-read';
import { wasReported } from './reported-failures';

export type ReadSection = <Data>(routePath: string, read: () => Promise<Data>) => Promise<SectionRead<Data>>;

export function createReadSection(logger: () => Logger, settled: () => Promise<void>): ReadSection {
  return async (routePath, read) => {
    try {
      return { outcome: 'read', data: await read() };
    } catch (thrown) {
      unstable_rethrow(thrown);
      logger().error(
        {
          event: 'request.failed',
          routePath,
          routeType: 'render',
          ...(wasReported(thrown) ? { alreadyLogged: true } : {}),
          error: describeError(thrown),
        },
        'A request failed on the server.',
      );
      await settled();
      return { outcome: 'missed' };
    }
  };
}
