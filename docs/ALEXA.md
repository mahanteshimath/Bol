# Alexa

Bol talks to Echo devices in two ways. Use either or both.

| | Bol Alexa skill (HELP doorbell) | Voice Monkey (spoken sentences) |
| --- | --- | --- |
| What happens | HELP on the board rings a doorbell chime ("Someone is at Bol Help") on every Echo | The Echo says each finished sentence, plus a horn and "name needs help" on HELP |
| Who sets it up | You, once, in the Alexa developer console | Each caregiver, in two minutes, at voicemonkey.io |
| In the app | Settings → Alexa → **Connect Alexa** | Settings → Alexa → paste token and device |
| Runs on | Amplify Gen 3 API plus a bridge Lambda (not deployed yet) | Voice Monkey's free tier, called from the phone |

The demo never calls either one. In the demo, HELP plays only the alarm on the phone.

## Voice Monkey

1. Sign in at <https://app.voicemonkey.io> with the caregiver's Amazon account and enable the Voice Monkey skill in the Alexa app.
2. Create a **speaker** device (for example `kitchen`) and copy the API token from the dashboard.
3. In Bol, open Settings → Alexa, paste the token and device, tick *Speak sentences on Alexa*, then press **Save** and **Test**.

The token stays in this browser's local storage and is not synced to the backend.

## Bol Help skill

The skill is a Smart Home skill with a single endpoint, the **Bol Help** doorbell. Account-linking OAuth endpoints and the directive handler are in the Bol API (`functions/bol/src/alexa/`). When the app calls `POST /api/alexa/help`, the API sends a `DoorbellPress` event to the Alexa Event Gateway. Presses are limited to one every 30 seconds per account.

A separate Lambda bridge is required because Alexa Smart Home needs a Lambda ARN; the template is [infra/bridge.yaml](../infra/bridge.yaml). The bridge and its weekly EventBridge schedule have **not** been deployed, so Alexa HELP and automatic weekly reports are not active in the Gen 3 preview. The preview also lacks the Alexa Send Events credentials (`ALEXA_CLIENT_ID` and `ALEXA_CLIENT_SECRET`).

To set it up, create a **development Smart Home skill** named "Bol Help" (not *Custom*: if the console asks for an invocation name, it is the wrong type) and use the following:

1. **Account linking:** use the API's authorization endpoint `https://preview-hyw5--bol.amplify.app/api/oauth/authorize` and token endpoint `https://preview-hyw5--bol.amplify.app/api/oauth/token`. Configure Authorization Code Grant and Refresh Token. Set the client ID to the environment's `LINK_CLIENT_ID` and the client secret to its `LINK_CLIENT_SECRET`; do not put the secret in source control or a command line.
2. **Alexa events:** under Permissions, turn on **Send Alexa Events** and set its LWA client ID and secret as Amplify Gen 3 environment secrets `ALEXA_CLIENT_ID` and `ALEXA_CLIENT_SECRET`. These are separate from the account-linking credentials.
3. **Smart Home endpoint:** deploy the bridge stack only after approving the AWS resource cost. Pass the skill ID to the stack and use its `BridgeArn` output as the skill's endpoint. The bridge forwards directives to `/api/alexa/directive` with a shared secret. Deploy in a Region Alexa supports for your users (us-east-1, eu-west-1 or us-west-2).
4. **App link:** configure the skill's enablement link as `VITE_ALEXA_SKILL_URL` for the front-end build so Settings can show **Connect Alexa**. Until the skill is certified there is no Skills Store page; the development skill only appears for the developer account under the **Dev** tab of *Your Skills* (`https://alexa.amazon.com/spa/index.html#skills/your-skills/?ref-suffix=ysa_gw`), or add testers under Distribution → *Beta Test*.

The OAuth server accepts only Alexa's redirect hosts, issues one-time authorization codes, stores token hashes in the server-only `alexa_links` table and limits HELP presses to one every 30 seconds. The phone alarm works without Alexa.

Once linked, the caregiver taps **Connect Alexa**, signs in with their Bol account, and Alexa discovers **Bol Help**. **Test HELP chime** rings it. In the Alexa app, turn on doorbell announcements for Bol Help so every Echo chimes.

### Troubleshooting

| `POST /api/alexa/help` returns | Meaning |
| --- | --- |
| `NOT_LINKED` | This Bol account hasn't linked the skill yet: tap Connect Alexa |
| `TOO_SOON` | HELP was pressed in the last 30 seconds; the earlier chime is still going |
| `FAILED` | The event gateway refused. Check the API logs (`aws amplifygen3 logs`); usually the Alexa client secret is wrong or *Send Alexa Events* is off |

The phone's alarm always sounds, whatever Alexa returns.
