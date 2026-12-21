import { a, defineData, type ClientSchema } from '@aws-amplify/backend';

const schema = a
  .schema({
    Language: a.enum(['kn', 'hi', 'en', 'ta', 'te', 'mr']),
    Category: a.enum(['people', 'actions', 'things', 'describing', 'social', 'places']),
    AudioSource: a.enum(['parent', 'polly', 'none']),

    Child: a.model({
      name: a.string().required(),
      age: a.integer(),
      primaryLanguage: a.ref('Language').required(),
      secondLanguage: a.ref('Language'),
      avatarKey: a.string(),
    }),

    Board: a
      .model({
        childId: a.id().required(),
        name: a.string().required(),
        columns: a.integer().default(4),
        rows: a.integer().default(5),
      })
      .secondaryIndexes((index) => [index('childId').queryField('boardsByChild')]),

    Card: a
      .model({
        childId: a.id().required(),
        boardId: a.id().required(),
        label: a.string().required(),
        labelLocal: a.string(),
        language: a.ref('Language').required(),
        category: a.ref('Category').required(),
        // "builtin:<id>" for core-word icons, otherwise an S3 path under media/{identityId}/
        imageKey: a.string().required(),
        audioKey: a.string(),
        audioSource: a.ref('AudioSource').required(),
        gridRow: a.integer().required(),
        gridCol: a.integer().required(),
        isCore: a.boolean().required(),
        hidden: a.boolean().default(false),
      })
      .secondaryIndexes((index) => [index('childId').queryField('cardsByChild')]),

    UsageDay: a
      .model({
        childId: a.id().required(),
        date: a.date().required(),
        taps: a.json(), // { [cardId]: { [hour]: count } }
        sentences: a.integer().default(0),
        maxSentenceLength: a.integer().default(0),
        newCardIds: a.id().array(),
      })
      .secondaryIndexes((index) => [
        index('childId').sortKeys(['date']).queryField('usageByChild'),
      ]),

    Report: a
      .model({
        childId: a.id().required(),
        weekStart: a.date().required(),
        stats: a.json(),
        coachNote: a.string(),
      })
      .secondaryIndexes((index) => [
        index('childId').sortKeys(['weekStart']).queryField('reportsByChild'),
      ]),

    Share: a
      .model({
        childId: a.id().required(),
        therapistEmail: a.email().required(),
        expiresAt: a.datetime().required(),
        active: a.boolean().required(),
      })
      .secondaryIndexes((index) => [
        index('childId').queryField('sharesByChild'),
        index('therapistEmail').queryField('sharesByEmail'),
      ]),
  })
  .authorization((allow) => [allow.owner()]);

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: { defaultAuthorizationMode: 'userPool' },
});
