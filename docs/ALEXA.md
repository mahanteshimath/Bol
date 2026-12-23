# Alexa

Bol talks to Echo devices in two ways. Use either or both.

| | Bol Alexa skill (HELP doorbell) | Voice Monkey (spoken sentences) |
| --- | --- | --- |
| What happens | HELP on the board rings a doorbell chime ("Someone is at Bol Help") on every Echo | The Echo says each finished sentence, plus a horn and "name needs help" on HELP |
| Who sets it up | You, once, in the Alexa developer console | Each caregiver, in two minutes, at voicemonkey.io |
| In the app | Settings → Alexa → **Connect Alexa** | Settings → Alexa → paste token and device |
| Runs on | Gen 3 API plus a bridge Lambda (not deployed yet) | Voice Monkey's free tier, called from the phone |

The demo never calls either one. In the demo, HELP plays only the alarm on the phone.

## Voice Monkey

1. Sign in at <https://app.voicemonkey.io> with the caregiver's Amazon account and enable the Voice Monkey skill in the Alexa app.
2. Create a **speaker** device (for example `kitchen`) and copy the API token from the dashboard.
3. In Bol, open Settings → Alexa, paste the token and device, tick *Speak sentences on Alexa*, then press **Save** and **Test**.

The token stays in this browser's local storage and is not synced to the backend.

## Gen 3 Bol Help skill

The Gen 3 account-linking OAuth endpoints and directive handler are in the Bol API. A separate Lambda bridge is required because Alexa Smart Home needs a Lambda ARN; the template is [infra/bridge.yaml](../infra/bridge.yaml). The bridge and its weekly EventBridge schedule have **not** been deployed, so Alexa HELP and automatic weekly reports are not active in the Gen 3 preview. The current preview also lacks the Alexa Send Events credentials (`ALEXA_CLIENT_ID` and `ALEXA_CLIENT_SECRET`).

Do not edit the existing Gen 2 skill or its configuration. When ready, create a **new development Smart Home skill** named "Bol Help (Gen 3)" and use the following:

1. **Account linking:** use the preview API's authorization endpoint `https://preview-hyw5--bol.amplify.app/api/oauth/authorize` and token endpoint `https://preview-hyw5--bol.amplify.app/api/oauth/token`. Configure Authorization Code Grant and Refresh Token. Set the client ID to the Gen 3 environment's `LINK_CLIENT_ID` and the client secret to its `LINK_CLIENT_SECRET`; do not put the secret in source control or a command line.
2. **Alexa events:** enable **Send Alexa Events** for the new skill and set its LWA client ID and secret as Gen 3 environment secrets `ALEXA_CLIENT_ID` and `ALEXA_CLIENT_SECRET`. These are separate from the account-linking credentials.
3. **Smart Home endpoint:** deploy the bridge stack only after approving the AWS resource cost. Pass the new skill ID to the stack and use its `BridgeArn` output as the skill's endpoint. The bridge forwards directives to `/api/alexa/directive` with a shared secret.
4. **App link:** after creating the new dev skill, configure `VITE_ALEXA_SKILL_URL` for the preview build so Settings can show the account-linking link. Then link a test account from the Alexa app and test HELP.

The Gen 3 OAuth server accepts only Alexa's redirect hosts, issues one-time authorization codes, stores token hashes in the server-only `alexa_links` table and limits HELP presses to one every 30 seconds. The phone alarm continues to work without Alexa.

## Gen 2 Bol Help skill (historical)

The skill is a Smart Home skill with a single endpoint, the **Bol Help** doorbell. The `alexa` Lambda ([amplify/functions/alexa/](../amplify/functions/alexa/)) handles account linking, discovery and state. When the app calls the `alexaHelp` mutation, the same Lambda sends a `DoorbellPress` event to the Alexa Event Gateway. Presses are limited to one every 30 seconds per account.

### 1. Create the skill

1. In the [Alexa developer console](https://developer.amazon.com/alexa/console/ask), choose **Create Skill** → *Smart Home*, named "Bol Help". Not *Custom*: if the console asks for an invocation name, it's the wrong type, and the Skill ID won't accept Smart Home directives.
2. Note the **Skill ID** (`amzn1.ask.skill.…`) and your **Vendor ID** (Settings → My IDs, or the account-linking redirect URLs).
3. Under **Permissions**, turn on **Send Alexa Events**. Copy the **Alexa Client Id** and **Alexa Client Secret** it shows. These are the LWA credentials the Lambda uses to send the doorbell event.

### 2. Deploy the backend with the skill switched on

```bash
npx ampx sandbox secret set ALEXA_CLIENT_ID      # the Alexa Client Id from step 1.3
npx ampx sandbox secret set ALEXA_CLIENT_SECRET  # the Alexa Client Secret from step 1.3
ALEXA_SKILL_ID=amzn1.ask.skill.xxxx ALEXA_VENDOR_ID=M2XXXXXXXX npx ampx sandbox
```

For Amplify Hosting, set the same two secrets under *Secrets* and the two variables under *Environment variables*. Optionally set `ALEXA_AUTH_DOMAIN` to choose the Cognito domain prefix (the default is `bol-` plus the last 12 characters of the skill ID).

The deploy adds:

- a Cognito hosted-UI domain and an `Alexa` app client (authorization-code grant, scopes `openid email aws.cognito.signin.user.admin`, the three Alexa redirect URLs)
- permission for `alexa-connectedhome.amazon.com` to invoke the Lambda, restricted to your skill ID
- the outputs `custom.alexaClientId` and `custom.alexaFunction` in `amplify_outputs.json`

### 3. Point the skill at the backend

In the skill's **Build** tab:

- **Default endpoint:** `custom.alexaFunction` (the Lambda ARN). Deploy in a Region Alexa supports for your users (us-east-1, eu-west-1 or us-west-2).
- **Account linking:**
  - Authorization URI: `https://<domain>.auth.<region>.amazoncognito.com/oauth2/authorize`
  - Access token URI: `https://<domain>.auth.<region>.amazoncognito.com/oauth2/token`
  - Client ID: `custom.alexaClientId`; Client secret: from the Cognito console (User pool → App clients → Alexa)
  - Auth scheme: *HTTP Basic*; scopes: `openid`, `email`, `aws.cognito.signin.user.admin`

[alexa/skill-package/skill.json](../alexa/skill-package/skill.json) is the matching manifest, with the `main` branch Lambda ARN filled in. With the ASK CLI (`ask configure`), you can do steps 1–3 without the console. Keep these quirks in mind:

- Create the skill without `apis.smartHome.endpoint`. Alexa rejects an endpoint until the Lambda has an `alexa-connectedhome.amazon.com` trigger for that exact skill ID, and a failed create leaves no usable skill.
- Add a temporary trigger with `aws lambda add-permission --statement-id bootstrap-alexa-smarthome --principal alexa-connectedhome.amazon.com --event-source-token <skillId> --action lambda:InvokeFunction`, then `ask smapi update-skill-manifest` with only the `manifest` object (no `manifestVersion`).
- `ask smapi get-skill-credentials -s <skillId>` returns the Send Alexa Events client ID and secret as `skillMessagingCredentials`. Amplify reads branch secrets from SSM `/amplify/<appId>/<branch>-branch-<hash>/ALEXA_CLIENT_ID` (SecureString), using the backend id, not the bare branch name. Check the exact path in the Lambda's `AMPLIFY_SSM_ENV_CONFIG` env var. A wrong path leaves the placeholder `<value will be resolved…>` as the client ID, and AcceptGrant then fails with `LWA 401` ("Unable to link the skill"). Setting the secret in the Amplify console (Hosting → Secrets) avoids this.
- After the deploy adds its own permission, remove the bootstrap one with `aws lambda remove-permission --statement-id bootstrap-alexa-smarthome`.

### 4. Turn on one-click connect in the app

Set the skill's enablement link (Distribution → *Skill link*, or `https://alexa.amazon.com/spa/index.html#skills/dp/<ASIN>`) as a build variable and redeploy the front end:

```
VITE_ALEXA_SKILL_URL=https://alexa.amazon.com/spa/index.html#skills/dp/B0XXXXXXX
```

Until the skill is certified there is no Skills Store page. The development skill only appears for the developer account, under the **Dev** tab of *Your Skills*. Point the variable there for now (`https://alexa.amazon.com/spa/index.html#skills/your-skills/?ref-suffix=ysa_gw`), or add testers under Distribution → *Beta Test*.

Settings → Alexa now shows **Connect Alexa**. The caregiver taps it, signs in with their Bol account, and Alexa discovers **Bol Help**. **Test HELP chime** rings it. In the Alexa app, turn on doorbell announcements for Bol Help so every Echo chimes.

### Troubleshooting

| `alexaHelp` returns | Meaning |
| --- | --- |
| `NOT_LINKED` | This Bol account hasn't linked the skill yet: tap Connect Alexa |
| `TOO_SOON` | HELP was pressed in the last 30 seconds; the earlier chime is still going |
| `FAILED` | The event gateway refused. Check the Lambda logs; usually the Alexa client secret is wrong or *Send Alexa Events* is off |

The phone's alarm always sounds, whatever Alexa returns.
