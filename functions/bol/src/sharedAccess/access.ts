export const SHARE_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

export type ShareRow = {
  id: string;
  childId: string;
  therapistEmail: string;
  expiresAt: string;
  active: boolean;
  owner: string;
  createdAt: string;
};
export type Caller = { email?: string; emailVerified?: boolean | string };

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

/**
 * Why this caller may NOT see this share's child, or undefined if they may. The reason is for the
 * log only: the caller is always told "not found", so nobody can tell a revoked share from a wrong id.
 */
export function shareProblem(
  share: ShareRow | undefined,
  childOwner: string | undefined,
  caller: Caller,
  now: Date,
) {
  if (!share) return 'no such share';
  // Only a verified address proves who this is ('true' as Cognito stores it, or a boolean).
  if (caller.emailVerified !== true && caller.emailVerified !== 'true') return 'email not verified';
  if (!caller.email || normalizeEmail(caller.email) !== normalizeEmail(share.therapistEmail))
    return 'not this therapist';
  if (!share.active) return 'revoked';
  // A parent can only share their own child: the share and the child must have the same owner.
  if (!childOwner || childOwner !== share.owner) return 'share is not by the child owner';
  const expires = Date.parse(share.expiresAt);
  const created = Date.parse(share.createdAt);
  if (!(expires > now.getTime())) return 'expired';
  // The app asks for 90 days; a longer date sent by hand is cut back to 90 from creation.
  if (!(created + SHARE_DAYS * DAY_MS + DAY_MS > now.getTime())) return 'past the 90-day limit';
  return undefined;
}
