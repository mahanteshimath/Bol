import { defineBackend } from '@aws-amplify/backend';
import { RemovalPolicy } from 'aws-cdk-lib';
import { OAuthScope } from 'aws-cdk-lib/aws-cognito';
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb';
import { PolicyStatement, ServicePrincipal } from 'aws-cdk-lib/aws-iam';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { alexa } from './functions/alexa/resource';
import { NOVA_MODEL_ID } from './functions/makeCards/config';
import { makeCards } from './functions/makeCards/resource';
import { sharedAccess } from './functions/sharedAccess/resource';
import { speakFallback } from './functions/speakFallback/resource';
import { weeklyReport } from './functions/weeklyReport/resource';
import { storage } from './storage/resource';

const backend = defineBackend({
  auth,
  data,
  storage,
  makeCards,
  speakFallback,
  weeklyReport,
  sharedAccess,
  alexa,
});

// A Cognito group's IAM role replaces the authenticated role for its members, which would drop the
// media/{entity_id}/* grant for every parent. Groups only label parents/therapists in the app, so every
// signed-in user gets the authenticated role (no token-based role mapping).
backend.auth.resources.cfnResources.cfnIdentityPoolRoleAttachment.roleMappings = undefined;

// AiQuota (id = owner#date) has no GraphQL API, so a client can never reset its own quota.
// It lives in the data stack so 'data'-group functions can use it without circular deps.
const aiQuota = new Table(backend.data.stack, 'AiQuota', {
  partitionKey: { name: 'id', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  timeToLiveAttribute: 'ttl',
  removalPolicy: RemovalPolicy.DESTROY,
});

// makeCards: reads the caller's Child and scene photo, spends quota, calls Rekognition and Nova Lite.
const fn = backend.makeCards.resources.lambda;
const bucket = backend.storage.resources.bucket;
backend.data.resources.tables['Child'].grantReadData(fn);
aiQuota.grantWriteData(fn);
bucket.grantRead(fn, 'media/*');
backend.makeCards.addEnvironment('CHILD_TABLE', backend.data.resources.tables['Child'].tableName);
backend.makeCards.addEnvironment('AI_QUOTA_TABLE', aiQuota.tableName);
backend.makeCards.addEnvironment('MEDIA_BUCKET', bucket.bucketName);
fn.addToRolePolicy(
  new PolicyStatement({ actions: ['rekognition:DetectLabels'], resources: ['*'] }),
);
fn.addToRolePolicy(
  new PolicyStatement({
    actions: ['bedrock:InvokeModel'],
    resources: [`arn:aws:bedrock:${backend.data.stack.region}::foundation-model/${NOVA_MODEL_ID}`],
  }),
);

// speakFallback: reads the caller's Card, spends Polly quota, synthesizes one short phrase.
const speak = backend.speakFallback.resources.lambda;
backend.data.resources.tables['Card'].grantReadData(speak);
aiQuota.grantWriteData(speak);
backend.speakFallback.addEnvironment('CARD_TABLE', backend.data.resources.tables['Card'].tableName);
backend.speakFallback.addEnvironment('AI_QUOTA_TABLE', aiQuota.tableName);
speak.addToRolePolicy(
  new PolicyStatement({ actions: ['polly:SynthesizeSpeech'], resources: ['*'] }),
);

// sharedAccess: lets an invited therapist read one child, read-only. The tables hold no therapist
// permissions, so this function is the only way in; it checks the Share row against the caller's email.
const shared = backend.sharedAccess.resources.lambda;
const sharedTables = backend.data.resources.tables;
for (const [name, env] of [
  ['Share', 'SHARE_TABLE'],
  ['Child', 'CHILD_TABLE'],
  ['Board', 'BOARD_TABLE'],
  ['Card', 'CARD_TABLE'],
  ['Report', 'REPORT_TABLE'],
] as const) {
  sharedTables[name].grantReadData(shared);
  backend.sharedAccess.addEnvironment(env, sharedTables[name].tableName);
}
shared.addToRolePolicy(
  new PolicyStatement({
    actions: ['dynamodb:Query'],
    resources: ['Share', 'Board', 'Card', 'Report'].map(
      (name) => `${sharedTables[name].tableArn}/index/*`,
    ),
  }),
);
bucket.grantRead(shared, 'media/*');
backend.sharedAccess.addEnvironment('MEDIA_BUCKET', bucket.bucketName);
// The therapist's email and whether it is verified come from Cognito, not from the token.
const userPool = backend.auth.resources.userPool;
backend.sharedAccess.addEnvironment('USER_POOL_ID', userPool.userPoolId);
shared.addToRolePolicy(
  new PolicyStatement({ actions: ['cognito-idp:AdminGetUser'], resources: [userPool.userPoolArn] }),
);

// weeklyReport: reads every child's usage and cards, writes Report rows, calls Nova Lite for the note.
const report = backend.weeklyReport.resources.lambda;
const tables = backend.data.resources.tables;
for (const [name, env] of [
  ['Child', 'CHILD_TABLE'],
  ['Card', 'CARD_TABLE'],
  ['UsageDay', 'USAGE_TABLE'],
] as const) {
  tables[name].grantReadData(report);
  backend.weeklyReport.addEnvironment(env, tables[name].tableName);
}
tables['Report'].grantWriteData(report);
// grantReadData covers the table, not its secondary indexes, and the report queries two of them.
report.addToRolePolicy(
  new PolicyStatement({
    actions: ['dynamodb:Query'],
    resources: [`${tables['Card'].tableArn}/index/*`, `${tables['UsageDay'].tableArn}/index/*`],
  }),
);
backend.weeklyReport.addEnvironment('REPORT_TABLE', tables['Report'].tableName);
aiQuota.grantWriteData(report);
backend.weeklyReport.addEnvironment('AI_QUOTA_TABLE', aiQuota.tableName);
report.addToRolePolicy(
  new PolicyStatement({
    actions: ['bedrock:InvokeModel'],
    resources: [`arn:aws:bedrock:${backend.data.stack.region}::foundation-model/${NOVA_MODEL_ID}`],
  }),
);

// alexa: the Bol Alexa skill. AlexaLink (Cognito sub -> Alexa refresh token, last HELP press) has no
// GraphQL API; only this function reads it. docs/ALEXA.md walks through creating the skill.
const alexaFn = backend.alexa.resources.lambda;
const alexaLink = new Table(backend.data.stack, 'AlexaLink', {
  partitionKey: { name: 'sub', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  removalPolicy: RemovalPolicy.DESTROY,
});
alexaLink.grantReadWriteData(alexaFn);
backend.alexa.addEnvironment('ALEXA_LINK_TABLE', alexaLink.tableName);

const skillId = process.env.ALEXA_SKILL_ID;
const vendorId = process.env.ALEXA_VENDOR_ID;
if (skillId && vendorId) {
  alexaFn.addPermission('AlexaSmartHome', {
    principal: new ServicePrincipal('alexa-connectedhome.amazon.com'),
    eventSourceToken: skillId,
  });
  // Account linking: Alexa signs the person in with their Bol account through Cognito's hosted UI.
  // COGNITO_ADMIN lets the skill's token call GetUser, which is how the Lambda learns who it is.
  userPool.addDomain('AlexaDomain', {
    cognitoDomain: { domainPrefix: process.env.ALEXA_AUTH_DOMAIN ?? `bol-${skillId.slice(-12)}` },
  });
  const alexaClient = userPool.addClient('Alexa', {
    generateSecret: true,
    oAuth: {
      flows: { authorizationCodeGrant: true },
      scopes: [OAuthScope.OPENID, OAuthScope.EMAIL, OAuthScope.COGNITO_ADMIN],
      callbackUrls: ['pitangui.amazon.com', 'layla.amazon.com', 'alexa.amazon.co.jp'].map(
        (host) => `https://${host}/api/skill/link/${vendorId}`,
      ),
    },
  });
  backend.addOutput({
    custom: { alexaClientId: alexaClient.userPoolClientId, alexaFunction: alexaFn.functionArn },
  });
}
