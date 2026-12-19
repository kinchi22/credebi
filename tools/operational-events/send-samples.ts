import { CATALOG, OPERATIONAL_EVENT_NAMES, sampleMessage } from '@repo/core/operational-events';
import { createDiscordWebhook } from '@repo/core/server';

const url = process.env['DISCORD_TEST_WEBHOOK_URL'] ?? '';

if (url === '') {
  console.log('DISCORD_TEST_WEBHOOK_URL is not set; no sample was sent.');
  process.exit(1);
}

const deliver = createDiscordWebhook({ url });
let failed = 0;

for (const event of OPERATIONAL_EVENT_NAMES) {
  try {
    await deliver(sampleMessage(event, new Date(), 'test'));
    console.log(`Sent a sample of "${event}" (${CATALOG[event].severity}) to #test.`);
  } catch (error) {
    failed += 1;
    console.log(`Could not send a sample of "${event}": ${error instanceof Error ? error.message : 'unknown failure'}`);
  }
}

process.exit(failed === 0 ? 0 : 1);
