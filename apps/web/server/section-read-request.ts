import 'server-only';
import { getReportingLogger, settleReports } from './container';
import { createReadSection } from './section-read';

export const readSection = createReadSection(getReportingLogger, settleReports);
