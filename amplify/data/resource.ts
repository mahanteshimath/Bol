import { a, defineData, type ClientSchema } from '@aws-amplify/backend';
import { alexa } from '../functions/alexa/resource';
import { makeCards } from '../functions/makeCards/resource';
import { sharedAccess } from '../functions/sharedAccess/resource';
import { speakFallback } from '../functions/speakFallback/resource';
import { weeklyReport } from '../functions/weeklyReport/resource';

const schema = a
  .schema({
    Language: a.enum(['kn', 'hi', 'en', 'ta', 'te', 'mr']),
    Category: a.enum(['people', 'actions', 'things', 'describing', 'social', 'places']),
    AudioSource: a.enum(['parent', 'polly', 'none']),
    CardMode: a.enum(['single', 'scene']),

    // Result of Snap a scene: boxes are 0–1 fractions of the photo.
    SuggestedBox: a.customType({
      left: a.float().required(),
      top: a.float().required(),
      width: a.float().required(),
      height: a.float().required(),
    }),
    SuggestedCard: a.customType({
      box: a.ref('SuggestedBox').required(),
      label: a.string().required(),
      labelLocal: a.string().required(),
      category: a.ref('Category').required(),
      confidence: a.float().required(),
    }),
    MakeCardsResult: a.customType({
      error: a.string(), // QUOTA_EXCEEDED | NOT_FOUND | BAD_REQUEST | FAILED
      cards: a.ref('SuggestedCard').array().required(),
    }),

    makeCards: a
      .mutation()
      .arguments({
        imageKey: a.string().required(),
        mode: a.ref('CardMode').required(),
        childId: a.id().required(),
      })
      .returns(a.ref('MakeCardsResult').required())
      .authorization((allow) => [allow.authenticated()])
      .handler(a.handler.function(makeCards)),

    // A computer voice (Polly) for a card without a recording: MP3 as base64, saved by the app.
    SpeakResult: a.customType({
      error: a.string(), // QUOTA_EXCEEDED | NOT_FOUND | BAD_REQUEST | FAILED
      audio: a.string(),
      spoken: a.string(), // 'hi' | 'en': the language Polly actually spoke
      needsRecording: a.boolean(),
    }),
    speakFallback: a
      .mutation()
      .arguments({ cardId: a.id().required() })
      .returns(a.ref('SpeakResult').required())
      .authorization((allow) => [allow.authenticated()])
      .handler(a.handler.function(speakFallback)),

    // "Generate report now": the same function as the Sunday schedule. endDate is the parent's own today.
    ReportResult: a.customType({
      error: a.string(), // QUOTA_EXCEEDED | NOT_FOUND | BAD_REQUEST | FAILED
      reportId: a.id(),
    }),
    generateReport: a
      .mutation()
      .arguments({ childId: a.id().required(), endDate: a.string().required() })
      .returns(a.ref('ReportResult').required())
      .authorization((allow) => [allow.authenticated()])
      .handler(a.handler.function(weeklyReport)),

    // HELP on the board rings every Echo the caregiver chose (Alexa Smart Home doorbell event).
    AlexaResult: a.customType({
      error: a.string(), // NOT_LINKED | TOO_SOON | FAILED
    }),
    alexaHelp: a
      .mutation()
      .returns(a.ref('AlexaResult').required())
      .authorization((allow) => [allow.authenticated()])
      .handler(a.handler.function(alexa)),

    // What a therapist may see. Without shareId: the children shared with the caller's verified email.
    // With it: one shared child, read-only (profile, board, photo links, latest report). JSON text,
    // or { error: 'NOT_FOUND' }. The Share rows themselves stay readable only by the parent.
    shared: a
      .query()
      .arguments({ shareId: a.id() })
      .returns(a.json().required())
      .authorization((allow) => [allow.authenticated()])
      .handler(a.handler.function(sharedAccess)),

    Child: a.model({
      name: a.string().required(),
      age: a.integer(),
      primaryLanguage: a.ref('Language').required(),
      secondLanguage: a.ref('Language'),
      avatarKey: a.string(),
      glow: a.boolean().default(true), // softly glow the cards used most at this time of day
      // Access, for people who can't tap precisely (paralysis, tremor, older adults). 0/unset = off.
      scanMs: a.integer(), // switch scanning: one step every scanMs; any key or tap selects
      dwellMs: a.integer(), // a mouse, head or eye pointer held still on a card this long selects it
      bigTiles: a.boolean().default(false), // larger words, thicker high-contrast edges
      needsRow: a.boolean().default(false), // pain, toilet, water, medicine… above the board
      helpButton: a.boolean().default(false), // big HELP: loud alarm here, and on Alexa if connected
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
        // sharedAccess trusts Share.owner === Child.owner, so nobody may hand a Share to another owner.
        owner: a.string().authorization((allow) => [allow.owner().to(['read', 'delete'])]),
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
