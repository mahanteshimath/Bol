/** The one place the Bedrock model ID lives. Nova Lite supports on-demand calls in us-east-1, so no inference profile is needed. */
export const NOVA_MODEL_ID = 'amazon.nova-lite-v1:0';

/**
 * Second detector for scene photos: Rekognition only boxes a few object types, so Nova 2 Lite looks
 * for the rest. It is called through the US inference profile, which the compute role must allow
 * (infra/compute-role-policy*.json). If the call is refused, cards come from Rekognition alone.
 * Set DETECT_MODEL_ID to an empty string to switch it off.
 */
export const DETECT_MODEL_ID = process.env.DETECT_MODEL_ID ?? 'us.amazon.nova-2-lite-v1:0';
/** Photos per parent per UTC day. */
export const MAX_PER_DAY = 30;

/**
 * Word checks (self-check, back-translation, Translate, everyday noun) per parent per UTC day, on
 * their own counter so they never use up photos. A photo needs at most four.
 */
export const MAX_CHECKS_PER_DAY = MAX_PER_DAY * 4;
