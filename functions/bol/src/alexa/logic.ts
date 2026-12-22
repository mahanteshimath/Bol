/** Pure Alexa Smart Home messages for the Bol Help doorbell, kept apart from AWS calls for tests. */

export const ENDPOINT_ID = 'bol-help';
/** Alexa drops doorbell presses closer together than this. */
export const COOLDOWN_MS = 30_000;

type Header = { namespace: string; name: string; messageId: string; correlationToken?: string };

const header = (h: Header) => ({ ...h, payloadVersion: '3' });

export function discoveryResponse(messageId: string) {
  return {
    event: {
      header: header({ namespace: 'Alexa.Discovery', name: 'Discover.Response', messageId }),
      payload: {
        endpoints: [
          {
            endpointId: ENDPOINT_ID,
            manufacturerName: 'Bol',
            friendlyName: 'Bol Help',
            description: 'The HELP button on the Bol board',
            displayCategories: ['DOORBELL'],
            capabilities: [
              {
                type: 'AlexaInterface',
                interface: 'Alexa.DoorbellEventSource',
                version: '3',
                proactivelyReported: true,
              },
              {
                type: 'AlexaInterface',
                interface: 'Alexa.EndpointHealth',
                version: '3.2',
                properties: {
                  supported: [{ name: 'connectivity' }],
                  proactivelyReported: false,
                  retrievable: true,
                },
              },
              { type: 'AlexaInterface', interface: 'Alexa', version: '3' },
            ],
          },
        ],
      },
    },
  };
}

export function acceptGrantResponse(messageId: string) {
  return {
    event: {
      header: header({
        namespace: 'Alexa.Authorization',
        name: 'AcceptGrant.Response',
        messageId,
      }),
      payload: {},
    },
  };
}

export function stateReport(messageId: string, correlationToken: string | undefined, now: Date) {
  return {
    event: {
      header: header({ namespace: 'Alexa', name: 'StateReport', messageId, correlationToken }),
      endpoint: { endpointId: ENDPOINT_ID },
      payload: {},
    },
    context: {
      properties: [
        {
          namespace: 'Alexa.EndpointHealth',
          name: 'connectivity',
          value: { value: 'OK' },
          timeOfSample: now.toISOString(),
          uncertaintyInMilliseconds: 0,
        },
      ],
    },
  };
}

export function errorResponse(messageId: string, type: string, message: string) {
  return {
    event: {
      header: header({ namespace: 'Alexa', name: 'ErrorResponse', messageId }),
      payload: { type, message },
    },
  };
}

/** The proactive event that makes every Echo the user chose chime "Someone is at Bol Help". */
export function doorbellPress(accessToken: string, messageId: string, now: Date) {
  return {
    context: {},
    event: {
      header: header({ namespace: 'Alexa.DoorbellEventSource', name: 'DoorbellPress', messageId }),
      endpoint: {
        scope: { type: 'BearerToken', token: accessToken },
        endpointId: ENDPOINT_ID,
      },
      payload: {
        cause: { type: 'PHYSICAL_INTERACTION' },
        timestamp: now.toISOString(),
      },
    },
  };
}

export const tooSoon = (lastPress: number | undefined, now: number) =>
  lastPress !== undefined && now - lastPress < COOLDOWN_MS;
