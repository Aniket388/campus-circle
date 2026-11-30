import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateNietEmail,
  generateAnonymousAlias,
  canAccessRoomContent,
  canExchangeDirectMessages,
  filterProfileForContext,
  calculateTrendingScore,
  validatePollInput,
  calculatePollBreakdown,
  applyPollVote,
  validateMandatoryGender,
  maskEmailForDisplay,
  sanitizeZeroIdLeak,
  validateOtpCode,
  validateProfileBuilderInput,
  validatePasswordStrength,
} from '../src/lib/logic.ts';
import { resolveButtonSoundProfile } from '../src/lib/sound.ts';

test('validateNietEmail accepts valid @niet.co.in emails', () => {
  const result = validateNietEmail('student.cs23@niet.co.in');
  assert.equal(result.valid, true);
  assert.equal(result.normalizedEmail, 'student.cs23@niet.co.in');

  const upper = validateNietEmail('STUDENT@NIET.CO.IN ');
  assert.equal(upper.valid, true);
  assert.equal(upper.normalizedEmail, 'student@niet.co.in');
});

test('validateNietEmail strictly rejects unauthorized domains and spoof attempts', () => {
  const badCases = [
    'student@gmail.com',
    'student@fake-niet.co.in',
    'student@niet.co.in.attacker.com',
    'student@niet.edu',
    'student@yahoo.co.in',
    '@niet.co.in',
    'student@',
    '',
    null,
    undefined,
  ];

  for (const email of badCases) {
    const result = validateNietEmail(email);
    assert.equal(result.valid, false, `Expected ${email} to be rejected`);
    assert.ok(result.error);
  }
});

test('generateAnonymousAlias creates aesthetic aliases with proper format', () => {
  const alias = generateAnonymousAlias();
  assert.match(alias, /^[A-Z][a-z]+-\d{3,4}$/);

  // Avoids existing aliases
  const existing = ['Orbit-123', 'Nova-456'];
  const newAlias = generateAnonymousAlias(existing);
  assert.ok(!existing.includes(newAlias));
});

test('canAccessRoomContent enforces open, request, and invite room privacy', () => {
  // Open room: anyone can view & post
  const openAccess = canAccessRoomContent({ joinPolicy: 'open' });
  assert.equal(openAccess.canViewContent, true);
  assert.equal(openAccess.canPost, true);

  // Request-to-join room: non-member cannot view content, can request join
  const requestAccess = canAccessRoomContent({ joinPolicy: 'request', membershipStatus: null });
  assert.equal(requestAccess.canViewContent, false);
  assert.equal(requestAccess.canPost, false);
  assert.equal(requestAccess.canRequestJoin, true);

  // Pending request cannot request again or view yet
  const pendingAccess = canAccessRoomContent({ joinPolicy: 'request', membershipStatus: 'pending' });
  assert.equal(pendingAccess.canViewContent, false);
  assert.equal(pendingAccess.canRequestJoin, false);

  // Approved active member can view & post
  const approvedAccess = canAccessRoomContent({ joinPolicy: 'request', membershipStatus: 'active' });
  assert.equal(approvedAccess.canViewContent, true);
  assert.equal(approvedAccess.canPost, true);

  // Invite-only room: non-member cannot request join through public action
  const inviteAccess = canAccessRoomContent({ joinPolicy: 'invite', membershipStatus: null });
  assert.equal(inviteAccess.canViewContent, false);
  assert.equal(inviteAccess.canRequestJoin, false);
});

test('canExchangeDirectMessages enforces mutual consent and blocking rules', () => {
  // Blocked accounts
  const blocked = canExchangeDirectMessages({
    requestStatus: 'accepted',
    isBlocked: true,
    recipientAllowsDms: true,
  });
  assert.equal(blocked.allowed, false);

  // DMs disabled by recipient
  const disabled = canExchangeDirectMessages({
    requestStatus: 'accepted',
    isBlocked: false,
    recipientAllowsDms: false,
  });
  assert.equal(disabled.allowed, false);

  // Pending request: message not allowed yet
  const pending = canExchangeDirectMessages({
    requestStatus: 'pending',
    isBlocked: false,
    recipientAllowsDms: true,
  });
  assert.equal(pending.allowed, false);

  // Accepted request: allowed!
  const accepted = canExchangeDirectMessages({
    requestStatus: 'accepted',
    isBlocked: false,
    recipientAllowsDms: true,
  });
  assert.equal(accepted.allowed, true);
});

test('filterProfileForContext strictly preserves privacy of email and gender', () => {
  const profile = {
    alias: 'Orbit-482',
    gender: 'Female',
    email: 'student@niet.co.in',
    avatar_seed: 'seed123',
    created_at: '2026-01-01',
  };

  // Feed author context: NO gender, NO email
  const feedAuthor = filterProfileForContext(profile, 'feed_author', false);
  assert.equal(feedAuthor.alias, 'Orbit-482');
  assert.equal(feedAuthor.gender, undefined);
  assert.equal(feedAuthor.email, undefined);

  // Comment author context: NO gender, NO email
  const commentAuthor = filterProfileForContext(profile, 'comment_author', false);
  assert.equal(commentAuthor.gender, undefined);
  assert.equal(commentAuthor.email, undefined);

  // Chat header context: NO gender, NO email
  const chatHeader = filterProfileForContext(profile, 'chat_header', false);
  assert.equal(chatHeader.gender, undefined);
  assert.equal(chatHeader.email, undefined);

  // Profile detail context: gender IS visible, but NOT email (for other students)
  const otherViewDetail = filterProfileForContext(profile, 'profile_detail', false);
  assert.equal(otherViewDetail.gender, 'Female');
  assert.equal(otherViewDetail.email, undefined);

  // Self view: shows own email and gender
  const selfView = filterProfileForContext(profile, 'profile_detail', true);
  assert.equal(selfView.gender, 'Female');
  assert.equal(selfView.email, 'student@niet.co.in');
});

test('calculateTrendingScore weights recent engagement higher than old posts', () => {
  const now = Date.now();
  const recentPost = calculateTrendingScore({
    upvotes: 15,
    commentCount: 5,
    createdAt: now - 1000 * 60 * 30, // 30 minutes ago
  });

  const oldPost = calculateTrendingScore({
    upvotes: 15,
    commentCount: 5,
    createdAt: now - 1000 * 60 * 60 * 72, // 3 days ago
  });

  assert.ok(recentPost > oldPost, 'Recent post should have higher trending score');
});

test('validatePollInput validates question and options correctly', () => {
  // Valid poll with 2 to 6 options
  const validResult = validatePollInput('Should the campus library extend hours?', [
    'Yes, until 10 PM',
    'No, current hours are fine',
    'Only during exams',
  ]);
  assert.equal(validResult.valid, true);
  assert.equal(validResult.cleanOptions?.length, 3);
  assert.equal(validResult.cleanQuestion, 'Should the campus library extend hours?');

  // Rejects empty/short question
  const shortQ = validatePollInput('Hi', ['Yes', 'No']);
  assert.equal(shortQ.valid, false);
  assert.ok(shortQ.error?.includes('at least 3 characters'));

  // Rejects less than 2 non-empty options
  const singleOpt = validatePollInput('Valid question?', ['Single Option', '   ']);
  assert.equal(singleOpt.valid, false);
  assert.ok(singleOpt.error?.includes('at least 2'));

  // Rejects duplicate options
  const dupe = validatePollInput('Valid question?', ['Option A', 'option a ']);
  assert.equal(dupe.valid, false);
  assert.ok(dupe.error?.includes('Duplicate'));

  // Rejects more than 6 options
  const tooMany = validatePollInput('Valid question?', ['1', '2', '3', '4', '5', '6', '7']);
  assert.equal(tooMany.valid, false);
  assert.ok(tooMany.error?.includes('more than 6'));
});

test('calculatePollBreakdown accurately calculates vote counts and percentages', () => {
  const options = [
    { id: '1', text: 'Option A', votes: 75 },
    { id: '2', text: 'Option B', votes: 25 },
  ];

  const breakdown = calculatePollBreakdown(options);
  assert.equal(breakdown.totalVotes, 100);
  assert.equal(breakdown.options[0].percentage, 75);
  assert.equal(breakdown.options[1].percentage, 25);

  // 0 votes case
  const zeroOptions = [
    { id: '1', text: 'A', votes: 0 },
    { id: '2', text: 'B', votes: 0 },
  ];
  const zeroBreakdown = calculatePollBreakdown(zeroOptions);
  assert.equal(zeroBreakdown.totalVotes, 0);
  assert.equal(zeroBreakdown.options[0].percentage, 0);
  assert.equal(zeroBreakdown.options[1].percentage, 0);
});

test('applyPollVote handles initial vote and switching votes properly', () => {
  const initial = [
    { id: '1', text: 'A', votes: 10 },
    { id: '2', text: 'B', votes: 5 },
  ];

  // Initial vote on option 1
  const afterVote = applyPollVote(initial, '1', null);
  assert.equal(afterVote.userVotedOptionId, '1');
  assert.equal(afterVote.options.find((o) => o.id === '1')?.votes, 11);
  assert.equal(afterVote.options.find((o) => o.id === '2')?.votes, 5);

  // Switch vote from option 1 to option 2
  const afterSwitch = applyPollVote(afterVote.options, '2', '1');
  assert.equal(afterSwitch.userVotedOptionId, '2');
  assert.equal(afterSwitch.options.find((o) => o.id === '1')?.votes, 10);
  assert.equal(afterSwitch.options.find((o) => o.id === '2')?.votes, 6);
});

test('validateMandatoryGender enforces compulsory gender selection', () => {
  assert.equal(validateMandatoryGender('Male').valid, true);
  assert.equal(validateMandatoryGender('Female').valid, true);
  assert.equal(validateMandatoryGender('Non-binary').valid, true);

  // Rejects empty, Prefer not to say, or invalid strings
  assert.equal(validateMandatoryGender('').valid, false);
  assert.equal(validateMandatoryGender('   ').valid, false);
  assert.equal(validateMandatoryGender('Prefer not to say').valid, false);
  assert.equal(validateMandatoryGender(null).valid, false);
  assert.equal(validateMandatoryGender(undefined).valid, false);
});

test('maskEmailForDisplay masks sensitive local part while preserving domain', () => {
  const masked = maskEmailForDisplay('student.orbit@niet.co.in');
  assert.equal(masked, 'st•••••t@niet.co.in');
  assert.ok(!masked.includes('orbit'));
});

test('sanitizeZeroIdLeak strips all internal database IDs and foreign keys', () => {
  const rawPayload = {
    id: 'conv_123',
    participant_1: 'usr_orbit_482',
    participant_2: 'usr_pixel_731',
    partner_id: 'usr_pixel_731',
    partner: {
      id: 'usr_pixel_731',
      alias: 'Pixel-731',
      avatar_seed: 'Pixel-731',
    },
    messages: [
      {
        id: 'dm_1',
        sender_id: 'usr_orbit_482',
        recipient_id: 'usr_pixel_731',
        body: 'Hello!',
      },
      {
        id: 'dm_2',
        sender_id: 'usr_pixel_731',
        body: 'Hi there!',
      },
    ],
  };

  const sanitized = sanitizeZeroIdLeak(rawPayload, 'usr_orbit_482') as any;
  assert.equal(sanitized.participant_1, undefined);
  assert.equal(sanitized.participant_2, undefined);
  assert.equal(sanitized.partner_id, undefined);
  assert.equal(sanitized.partner.id, undefined);
  assert.equal(sanitized.partner.alias, 'Pixel-731');
  assert.equal(sanitized.messages[0].is_self, true);
  assert.equal(sanitized.messages[0].sender_id, 'self');
  assert.equal(sanitized.messages[0].recipient_id, undefined);
  assert.equal(sanitized.messages[1].is_self, false);
  assert.equal(sanitized.messages[1].sender_id, 'anonymous_peer');
});

test('validateOtpCode accepts exact 6-digit codes and rejects malformed inputs', () => {
  assert.equal(validateOtpCode('123456').valid, true);
  assert.equal(validateOtpCode(' 009812 ').cleanCode, '009812');

  for (const bad of ['', '12345', '1234567', '12ab56', 'abcdef', null, undefined]) {
    assert.equal(validateOtpCode(bad).valid, false, `Expected ${String(bad)} to be rejected`);
  }
});

test('validateProfileBuilderInput validates compulsory gender, academic fields, tags, and bio', () => {
  const valid = validateProfileBuilderInput({
    alias: 'Orbit-482',
    gender: 'Female',
    avatar_seed: 'OR-482',
    avatar_style: 'pink',
    branch: 'CSE-AIML',
    academic_year: '3rd Year',
    campus_status: 'Campus Hostel',
    skills_interests: ['DSA', 'AI / ML', 'dsa', '  Robotics  '],
    clubs: ['NIET Coding Club', 'Robotics Society'],
    bio: 'Building open-source campus tools at NIET.',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.cleaned?.avatar_style, 'pink');
  assert.equal(valid.cleaned?.branch, 'CSE-AIML');
  assert.deepEqual(valid.cleaned?.skills_interests, ['DSA', 'AI / ML', 'Robotics']);

  // Rejects missing compulsory gender
  const noGender = validateProfileBuilderInput({
    alias: 'Orbit-482',
    gender: 'Prefer not to say',
    branch: 'CSE',
  });
  assert.equal(noGender.valid, false);

  // Rejects invalid branch
  const badBranch = validateProfileBuilderInput({
    alias: 'Orbit-482',
    gender: 'Male',
    branch: 'Unknown Dept',
  });
  assert.equal(badBranch.valid, false);

  // Rejects > 8 skills
  const tooManySkills = validateProfileBuilderInput({
    alias: 'Orbit-482',
    gender: 'Male',
    skills_interests: ['1', '2', '3', '4', '5', '6', '7', '8', '9'],
  });
  assert.equal(tooManySkills.valid, false);

  // Rejects bio > 200 chars
  const longBio = validateProfileBuilderInput({
    alias: 'Orbit-482',
    gender: 'Non-binary',
    bio: 'x'.repeat(201),
  });
  assert.equal(longBio.valid, false);
});

test('validatePasswordStrength enforces minimum length, letter+number complexity, and confirmation match', () => {
  assert.equal(validatePasswordStrength('Campus2026!', 'Campus2026!').valid, true);
  assert.equal(validatePasswordStrength('nietpass1').valid, true);

  assert.equal(validatePasswordStrength('').valid, false);
  assert.equal(validatePasswordStrength('short1').valid, false);
  assert.equal(validatePasswordStrength('onlyletters').valid, false);
  assert.equal(validatePasswordStrength('12345678').valid, false);
  assert.equal(validatePasswordStrength('Campus2026!', 'Campus2027!').valid, false);
  assert.equal(validatePasswordStrength('a'.repeat(129) + '1').valid, false);
  assert.equal(validatePasswordStrength(null).valid, false);
});

test('resolveButtonSoundProfile maps button semantics to distinct tactile sound profiles', () => {
  assert.equal(resolveButtonSoundProfile({ dataSound: 'upvote' }), 'upvote');
  assert.equal(resolveButtonSoundProfile({ dataSound: 'downvote' }), 'downvote');
  assert.equal(resolveButtonSoundProfile({ dataSound: 'swipe' }), 'swipe');
  assert.equal(resolveButtonSoundProfile({ className: 'neu-btn-accent px-4' }), 'primary');
  assert.equal(resolveButtonSoundProfile({ className: 'button button--primary' }), 'primary');
  assert.equal(resolveButtonSoundProfile({ type: 'submit' }), 'primary');
  assert.equal(resolveButtonSoundProfile({ role: 'tab' }), 'toggle');
  assert.equal(resolveButtonSoundProfile({ ariaPressed: 'true' }), 'toggle');
  assert.equal(resolveButtonSoundProfile({ className: 'button' }), 'tap');
});
