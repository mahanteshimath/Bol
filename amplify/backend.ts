import { defineBackend } from '@aws-amplify/backend';
import { RemovalPolicy } from 'aws-cdk-lib';
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { storage } from './storage/resource';

const backend = defineBackend({ auth, data, storage });

// A Cognito group's IAM role replaces the authenticated role for its members, which would drop the
// media/{entity_id}/* grant for every parent. Groups only label parents/therapists in the app, so every
// signed-in user gets the authenticated role (no token-based role mapping).
backend.auth.resources.cfnResources.cfnIdentityPoolRoleAttachment.roleMappings = undefined;

// AiQuota (id = owner#date) has no GraphQL API, so a client can never reset its own quota.
// It lives in the data stack so 'data'-group functions can use it without circular deps.
new Table(backend.data.stack, 'AiQuota', {
  partitionKey: { name: 'id', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  timeToLiveAttribute: 'ttl',
  removalPolicy: RemovalPolicy.DESTROY,
});
