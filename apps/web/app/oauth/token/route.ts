import { getContainer, getReportingLogger } from '../../../server/container';
import { serveToken } from '../../../server/oauth-token';
import { reporting } from '../../../server/unexpected-failure';

export const POST = reporting(getReportingLogger, 'oauth.token_failed', serveToken(getContainer), {
  routePath: '/oauth/token',
});
