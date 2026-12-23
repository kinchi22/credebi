import 'server-only';
import { headers } from 'next/headers';
import { getReportingLogger, settleReports } from './container';
import { createReadSection } from './section-read';

export const readSection = createReadSection(getReportingLogger, settleReports, headers);
