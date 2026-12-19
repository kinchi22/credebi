import { getContainer, getReportingLogger } from '../../server/container';
import { serveMcp } from '../../server/mcp';
import { reporting } from '../../server/unexpected-failure';

const serve = reporting(getReportingLogger, 'mcp.request_failed', serveMcp(getContainer), {
  routePath: '/mcp',
});

export const GET = serve;

export const POST = serve;

export const DELETE = serve;
