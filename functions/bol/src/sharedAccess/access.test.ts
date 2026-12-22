import { describe, expect, it } from 'vitest';
import { shareProblem, type Caller, type ShareRow } from './access';

const now = new Date('2027-01-10T12:00:00Z');
const share: ShareRow = {
  id: 's1',
  childId: 'c1',
  therapistEmail: 'Dr.Rao@Clinic.example',
  expiresAt: '2027-02-01T00:00:00Z',
  active: true,
  owner: 'sub-a::alice',
  createdAt: '2027-01-02T00:00:00Z',
};
const therapist: Caller = { email: 'dr.rao@clinic.example', emailVerified: true };
const check = (over: Partial<ShareRow> = {}, owner = 'sub-a::alice', caller: Caller = therapist) =>
  shareProblem({ ...share, ...over }, owner, caller, now);

describe('shareProblem', () => {
  it('lets the invited therapist in, whatever the letter case of the address', () => {
    expect(check()).toBeUndefined();
    expect(check({ therapistEmail: 'DR.RAO@CLINIC.EXAMPLE ' })).toBeUndefined();
  });

  it('turns away anyone else', () => {
    expect(check({}, 'sub-a::alice', { email: 'other@x.example', emailVerified: true })).toBe(
      'not this therapist',
    );
    expect(check({}, 'sub-a::alice', { emailVerified: true })).toBe('not this therapist');
  });

  it('needs a verified address: an unverified one proves nothing', () => {
    expect(check({}, 'sub-a::alice', { email: therapist.email, emailVerified: false })).toBe(
      'email not verified',
    );
    expect(check({}, 'sub-a::alice', { email: therapist.email })).toBe('email not verified');
    expect(check({}, 'sub-a::alice', { email: therapist.email, emailVerified: 'true' })).toBe(
      undefined,
    );
  });

  it('stops at once when the parent revokes', () => {
    expect(check({ active: false })).toBe('revoked');
  });

  it('stops when the share has expired', () => {
    expect(check({ expiresAt: '2027-01-10T11:59:59Z' })).toBe('expired');
    expect(check({ expiresAt: 'not a date' })).toBe('expired');
  });

  it('cuts a hand-made long expiry back to 90 days from creation', () => {
    const long = { expiresAt: '2099-01-01T00:00:00Z' };
    expect(check({ ...long, createdAt: '2026-10-20T00:00:00Z' })).toBeUndefined(); // day 82
    expect(check({ ...long, createdAt: '2026-10-01T00:00:00Z' })).toBe('past the 90-day limit');
  });

  it("refuses a share that isn't by the child's owner, so nobody can share another family's child", () => {
    expect(check({}, 'sub-b::bob')).toBe('share is not by the child owner');
    expect(shareProblem(share, undefined, therapist, now)).toBe('share is not by the child owner');
  });

  it('refuses a share that does not exist', () => {
    expect(shareProblem(undefined, 'sub-a::alice', therapist, now)).toBe('no such share');
  });
});
