import { describe, expect, it } from 'vitest';
import { describeError } from '../../logging/domain/describe-error';
import { classify, classifyRefusal, thresholdOf } from './classify';

describe('classify', () => {
  it('names a connection error code Database unreachable whatever the event', () => {
    const error = describeError(Object.assign(new Error('x'), { code: 'ECONNREFUSED' }));

    expect(classify({ event: 'anything.at_all', error })).toBe('Database unreachable');
  });

  it('names a failed health probe Database unreachable', () => {
    expect(classify({ event: 'health.probe_unreachable' })).toBe('Database unreachable');
  });

  it('names any other error line Server errors', () => {
    expect(classify({ event: 'entries.search_failed' })).toBe('Server errors');
    expect(classify({ event: 'x', error: describeError(new Error('boom')) })).toBe('Server errors');
  });

  it('names a stored record that broke a rule Stored data invalid', () => {
    expect(classify({ event: 'entries.stored_entry_invalid' })).toBe('Stored data invalid');
    expect(classify({ event: 'entries.stored' })).toBe('Server errors');
    expect(classify({ event: 'Entries.stored_entry_invalid' })).toBe('Server errors');
    expect(classify({ event: 'entries.stored_entry_invalid.again' })).toBe('Server errors');
    expect(classify({ event: 'entries.stored_' })).toBe('Server errors');
  });

  it('leaves a line already logged elsewhere uncounted, whatever its error code', () => {
    expect(classify({ event: 'request.failed', alreadyLogged: true })).toBeUndefined();
    const reset = describeError(Object.assign(new Error('x'), { code: 'ECONNRESET' }));
    expect(classify({ event: 'request.failed', alreadyLogged: true, error: reset })).toBeUndefined();
    expect(classify({ event: 'health.probe_unreachable', alreadyLogged: true })).toBeUndefined();
    expect(classify({ event: 'request.failed', alreadyLogged: false })).toBe('Server errors');
  });

  it.each([
    ['08P01', true],
    ['08a00', false],
    ['x08006', false],
    ['08006x', false],
    ['0800', false],
    ['80006', false],
    ['08-06', false],
  ])('treats the code %j as a connection failure: %s', (code, counts) => {
    const error = describeError(Object.assign(new Error('x'), { code }));

    expect(classify({ event: 'a.b', error })).toBe(counts ? 'Database unreachable' : 'Server errors');
  });

  it.each([
    ['auth.google_discovery_failed', 'Google sign-in unavailable'],
    ['auth.google_exchange_failed', 'Google sign-in unavailable'],
    ['message_to_the_owner.delivery_failed', 'Message delivery failed'],
    ['assistant.key_refused', 'Assistant refused'],
    ['assistant.credit_spent', 'Assistant refused'],
  ])('counts a connection error code on the line %s as %s, not the database', (event, expected) => {
    const error = describeError(Object.assign(new Error('x'), { code: 'ENOTFOUND' }));

    expect(classify({ event, error })).toBe(expected);
  });

  it.each([
    'request.failed',
    'trpc.procedure_failed',
    'context.failed',
    'mcp.request_failed',
    'mcp.tool_failed',
    'mcp.access_token_failed',
    'oauth.token_failed',
  ])('counts a connection error code on the request-level line %s as nothing', (event) => {
    const error = describeError(Object.assign(new Error('aborted'), { code: 'ECONNRESET' }));

    expect(classify({ event, error })).toBeUndefined();
    expect(classify({ event, error: describeError(new Error('boom')) })).toBe('Server errors');
  });

  it('counts a connection error code on an adapter line as the database', () => {
    const error = describeError(Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' }));

    expect(classify({ event: 'entries.find_failed', error })).toBe('Database unreachable');
  });

  it.each([
    'accounts.collapse_refused',
    'charts.change_refused',
    'operational_events.delivery_failed',
  ])('counts nothing on the line %s', (event) => {
    const error = describeError(Object.assign(new Error('x'), { code: 'ENOTFOUND' }));

    expect(classify({ event, error })).toBeUndefined();
  });

  it('still counts a connection error code on a line that merely resembles those', () => {
    const error = describeError(Object.assign(new Error('x'), { code: 'ENOTFOUND' }));

    expect(classify({ event: 'auth.session_lookup_failed', error })).toBe('Database unreachable');
    expect(classify({ event: 'message_to_the_owner.lookup_failed', error })).toBe(
      'Database unreachable',
    );
  });
});

describe('classifyRefusal', () => {
  it.each(['auth.google_sign_in_refused', 'mcp.access_token_not_live', 'oauth.token_invalid_grant'])(
    'counts the line %s as an authentication refusal',
    (event) => {
      expect(classifyRefusal({ event })).toBe('Authentication refusals');
    },
  );

  it.each(['auth.google_sign_in_cancelled', 'auth.google_client_rejected', 'request.failed'])(
    'counts nothing on the line %s',
    (event) => {
      expect(classifyRefusal({ event })).toBeUndefined();
    },
  );
});

describe('thresholdOf', () => {
  it('asks for one occurrence when Google refuses the credentials of the app, and for no override otherwise', () => {
    expect(thresholdOf({ event: 'auth.google_client_rejected' })).toBe(1);
    expect(thresholdOf({ event: 'auth.google_discovery_failed' })).toBeUndefined();
  });

  it('names Google refusing the credentials of the app Google sign-in unavailable', () => {
    expect(classify({ event: 'auth.google_client_rejected' })).toBe('Google sign-in unavailable');
  });
});
