# Alexa

Bol talks to Echo devices in two ways. Use either or both.

|                | Bol Alexa skill (HELP doorbell)                                                   | Voice Monkey (spoken sentences)                                                 |
| -------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| What happens   | HELP on the board rings a doorbell chime ("Someone is at Bol Help") on every Echo | The Echo says each finished sentence, plus a horn and "name needs help" on HELP |
| Who sets it up | You, once, in the Alexa developer console                                         | Each caregiver, in two minutes, at voicemonkey.io                               |
| In the app     | Settings → Alexa → **Connect Alexa**                                              | Settings → Alexa → paste token and device                                       |
| Runs on        | Amplify Gen 3 API plus the bridge Lambda (deployed; the skill is created by hand) | Voice Monkey's free tier, called from the phone                                 |

The demo never calls either one. In the demo, HELP plays only the alarm on the phone.

## Voice Monkey

1. Sign in at <https://app.voicemonkey.io> with the caregiver's Amazon account and enable the Voice Monkey skill in the Alexa app.
2. Create a **speaker** device (for example `kitchen`) and copy the API token from the dashboard.
3. In Bol, open Settings → Alexa, paste the token and device, tick _Speak sentences on Alexa_, then press **Save** and **Test**.

The token stays in this browser's local storage and is not synced to the backend.

## Bol Help skill

The skill is a Smart Home skill with a single endpoint, the **Bol Help** doorbell. Account-linking OAuth endpoints and the directive handler are in the Bol API (`functions/bol/src/alexa/`). When the app calls `POST /api/alexa/help`, the API sends a `DoorbellPress` event to the Alexa Event Gateway. Presses are limited to one every 30 seconds per account.

A separate Lambda bridge is required because Alexa Smart Home needs a Lambda ARN; the template is [infra/bridge.yaml](../infra/bridge.yaml). It is deployed once per environment, as the CloudFormation stacks `bol-bridge-preview` and `bol-bridge-production`, and each runs that environment's Sunday report. **Alexa runs on production** (since 24 Dec 2026): skill `amzn1.ask.skill.a6078d81-9f7b-4837-ba16-8fbc7b8236ed` (**Bol Help**, locales `en-US` and `en-IN`) has the `bol-bridge-production` Lambda as its endpoint, `alexa::async_event:write` permission, and Account Linking against `https://bol.amplify.app/api/oauth/authorize` and `/api/oauth/token` (`clientId: alexa-bol`, `HTTP_BASIC`, a production-only `LINK_CLIENT_SECRET`). Production secrets `ALEXA_CLIENT_ID`, `ALEXA_CLIENT_SECRET`, `LINK_CLIENT_SECRET` and `VITE_ALEXA_SKILL_URL` are set and deployed (`bx7bxq5bjh`), and `bol-bridge-production` accepts only this skill. Accounts linked while the skill pointed at preview hold preview tokens: disable and re-enable **Bol Help** in the Alexa app once to link against production. The preview bridge is still locked to the skill, but the skill no longer calls it.

To set it up, create a **development Smart Home skill** named "Bol Help" (not _Custom_: if the console asks for an invocation name, it is the wrong type) and use the following:

1. **Account linking:** use the API's authorization endpoint `https://bol.amplify.app/api/oauth/authorize` and token endpoint `https://bol.amplify.app/api/oauth/token`. Configure Authorization Code Grant and Refresh Token. Set the client ID to the environment's `LINK_CLIENT_ID` and the client secret to its `LINK_CLIENT_SECRET`; do not put the secret in source control or a command line.
2. **Alexa events:** under Permissions, turn on **Send Alexa Events** and set its LWA client ID and secret as Amplify Gen 3 environment secrets `ALEXA_CLIENT_ID` and `ALEXA_CLIENT_SECRET`. These are separate from the account-linking credentials.
3. **Smart Home endpoint:** the bridge stack exists. Update it with the skill ID (see _Steps still to do by hand_ below) and use its `BridgeArn` output as the skill's endpoint. The bridge forwards directives to `/api/alexa/directive` with a shared secret. Deploy in a Region Alexa supports for your users (us-east-1, eu-west-1 or us-west-2).
4. **App link:** configure the skill's enablement link as `VITE_ALEXA_SKILL_URL` for the front-end build so Settings can show **Connect Alexa**. Until the skill is certified there is no Skills Store page; the development skill only appears for the developer account under the **Dev** tab of _Your Skills_ (`https://alexa.amazon.com/spa/index.html#skills/your-skills/?ref-suffix=ysa_gw`), or add testers under Distribution → _Beta Test_.

The OAuth server accepts only Alexa's redirect hosts, issues one-time authorization codes, stores token hashes in the server-only `alexa_links` table and limits HELP presses to one every 30 seconds. The phone alarm works without Alexa.

Once linked, the caregiver taps **Connect Alexa**, signs in with their Bol account, and Alexa discovers **Bol Help**. **Test HELP chime** rings it. In the Alexa app, turn on doorbell announcements for Bol Help so every Echo chimes.

### Steps still to do by hand

Steps 1–8 were completed via `ask smapi` and `aws amplifygen3` on 23 Dec 2026 (preview) and repeated for production on 24 Dec 2026 for skill `amzn1.ask.skill.a6078d81-9f7b-4837-ba16-8fbc7b8236ed`. Only the Alexa app account-link and physical Echo check (steps 8b–10) are done by a person; steps 1–7 are kept below as a reference if you ever rebuild the skill.

1. Go to <https://developer.amazon.com/alexa/console/ask>. Skill `amzn1.ask.skill.a6078d81-…` already exists and the bridge is locked to it: open it and skip step 3. Only if it is gone, or isn't a Smart Home skill, choose **Create Skill**: name it `Bol Help`, choose the **Smart Home** experience/model and **Provision your own** hosting, create it, and copy its **Skill ID** for step 3. Either way, add the locales your Echo uses (_English (IN)_, and _Hindi (IN)_ if wanted, next to _English (US)_).
2. Get the bridge ARN:
   `aws cloudformation describe-stacks --stack-name bol-bridge-production --region us-east-1 --profile hackathon --query "Stacks[0].Outputs[?OutputKey=='BridgeArn'].OutputValue" --output text`
3. Let only this skill invoke the bridge by redeploying the stack with the skill ID. `UsePreviousValue` keeps the secret, which must stay equal to the environment's `BRIDGE_SECRET`:
   `aws cloudformation update-stack --stack-name bol-bridge-production --use-previous-template --capabilities CAPABILITY_IAM --region us-east-1 --profile hackathon --parameters ParameterKey=ApiUrl,UsePreviousValue=true ParameterKey=BridgeSecret,UsePreviousValue=true ParameterKey=AlexaSkillId,ParameterValue=amzn1.ask.skill.YOUR-ID`
4. In the skill's **Smart Home** page, paste the bridge ARN as the **Default endpoint**. If you added an India locale, also tick **Europe and India** and paste the same ARN there, then save. Amazon recommends a Lambda in eu-west-1 for those locales. The bridge is in us-east-1, which Alexa can still call; it only adds a little latency to discovery. The doorbell chime itself is sent by the API, not the bridge.
5. Under **Account Linking**, choose _Auth Code Grant_. Set the Authorization URI to `https://bol.amplify.app/api/oauth/authorize` and the Access Token URI to `https://bol.amplify.app/api/oauth/token`. Set the Client ID to `alexa-bol`. Amplify secrets can't be read back, so pick a new random client secret, store it with `aws amplifygen3 var set LINK_CLIENT_SECRET --secret -e production`, and paste the same value as the Client Secret. Use _HTTP Basic_ authentication (the API also accepts form credentials) and any scope, for example `bol` (the API doesn't check it). Save, then copy the three **Alexa Redirect URLs** shown; the API already accepts Alexa's redirect hosts.
6. Under **Permissions**, turn on **Send Alexa Events** and copy its Client ID and Client Secret. Store them as preview secrets without echoing them:
   `aws amplifygen3 var set ALEXA_CLIENT_ID --secret -e production` and `aws amplifygen3 var set ALEXA_CLIENT_SECRET --secret -e production`
7. Optional, for the in-app **Connect Alexa** button: `aws amplifygen3 var set VITE_ALEXA_SKILL_URL -e production` with the skill's Dev-tab link.
8. Redeploy production so the new variables take effect: `aws amplifygen3 deploy -e production`. Then, in the Alexa app on the same Amazon account, go to _Skills → Your Skills → Dev_, enable **Bol Help**, sign in with a Bol account, discover devices, and turn on doorbell announcements.
9. Test: Settings → Alexa → **Test HELP chime**. Every Echo should chime within a few seconds.
10. Run the end-to-end check near the Echo, with the Bol account that linked the skill. It checks the OAuth redirect rules, presses HELP (expects `{}`), presses again (expects `TOO_SOON`), and asks whether you heard the chime. It creates and deletes nothing:
    `BOL_EMAIL=… BOL_PASSWORD=… BOL_API_URL=https://bol.amplify.app/api npx tsx scripts/verify-alexa.ts` (plus `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY`, as for the other verify scripts).

Secrets this sets on production: `ALEXA_CLIENT_ID` and `ALEXA_CLIENT_SECRET` (step 6), `LINK_CLIENT_SECRET` only if you pick a new one (step 5), and optionally the plain variable `VITE_ALEXA_SKILL_URL` (step 7). `LINK_CLIENT_ID` (`alexa-bol`) and `BRIDGE_SECRET` are already set.

### Troubleshooting

| `POST /api/alexa/help` returns | Meaning                                                                                                                                        |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `NOT_LINKED`                   | This Bol account hasn't linked the skill yet: tap Connect Alexa                                                                                |
| `TOO_SOON`                     | HELP was pressed in the last 30 seconds; the earlier chime is still going                                                                      |
| `FAILED`                       | The event gateway refused. Check the API logs (`aws amplifygen3 logs`); usually the Alexa client secret is wrong or _Send Alexa Events_ is off |

The phone's alarm always sounds, whatever Alexa returns.
