import { describe, expect, it } from 'vitest';
import { discoveryResponse, doorbellPress, ENDPOINT_ID, stateReport, tooSoon } from './logic';

describe('alexa logic', () => {
  it('discovers one doorbell that reports presses proactively', () => {
    const [ep] = discoveryResponse('m1').event.payload.endpoints;
    expect(ep.endpointId).toBe(ENDPOINT_ID);
    expect(ep.displayCategories).toEqual(['DOORBELL']);
    expect(ep.capabilities).toContainEqual(
      expect.objectContaining({
        interface: 'Alexa.DoorbellEventSource',
        proactivelyReported: true,
      }),
    );
  });

  it('builds a doorbell press for the linked user', () => {
    const now = new Date('2025-01-01T10:00:00Z');
    const { event } = doorbellPress('tok', 'm2', now);
    expect(event.header).toMatchObject({ name: 'DoorbellPress', payloadVersion: '3' });
    expect(event.endpoint.scope).toEqual({ type: 'BearerToken', token: 'tok' });
    expect(event.payload.timestamp).toBe('2025-01-01T10:00:00.000Z');
  });

  it('echoes the correlation token in a state report', () => {
    expect(stateReport('m3', 'c', new Date()).event.header.correlationToken).toBe('c');
  });

  it('holds presses closer than 30 seconds', () => {
    expect(tooSoon(undefined, 1_000)).toBe(false);
    expect(tooSoon(0, 29_999)).toBe(true);
    expect(tooSoon(0, 30_000)).toBe(false);
  });
});
