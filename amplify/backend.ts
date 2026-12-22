import { defineBackend } from '@aws-amplify/backend';
import { RemovalPolicy } from 'aws-cdk-lib';
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { NOVA_MODEL_ID } from './functions/makeCards/config';
import { makeCards } from './functions/makeCards/resource';
import { speakFallback } from './functions/speakFallback/resource';
import { storage } from './storage/resource';

const backend = defineBackend({ auth, data, storage, makeCards, speakFallback });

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
