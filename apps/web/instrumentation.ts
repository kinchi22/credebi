import { type Instrumentation } from 'next';
import { getReportingLogger, settleReports } from './server/container';
import { createOnRequestError } from './server/request-error';

export const onRequestError: Instrumentation.onRequestError = (...args) =>
  createOnRequestError(getReportingLogger(), settleReports)(...args);
