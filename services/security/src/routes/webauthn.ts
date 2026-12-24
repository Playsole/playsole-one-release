import { Router } from 'express';
import { z } from 'zod';
import { randomBytes } from 'node:crypto';
import {
  generateRegistrationOptions,
  generateAuthenticationOptions,
  verifyRegistrationResponse,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import { audit, getSupabase } from '@playsole-one/shared';
import {
  setUserMfaState,
  listWebAuthnCredentials, getWebAuthnCredential, getWebAuthnCredentialById, createWebAuthnCredential,
  updateCredentialCounter, deleteWebAuthnCredential,
  createMfaChallenge, consumeMfaChallenge,
  listTotpMethods, deleteBackupCodes,
} from '../store';
import { config, getExpectedOrigins, getRpId } from '../config';

const router = Router();

function requireUser(req: Record<string, any>, res: any): { userId: string; tenantId?: string } | null {
  const userId = req.headers['x-authenticated-user-id'];
  if (userId && typeof userId === 'string') {
    const tenantId = req.headers['x-tenant-id'];
    return { userId, tenantId: typeof tenantId === 'string' ? tenantId : undefined };
  }
  res.status(401).json({ error: 'invalid_token', error_description: 'Missing or invalid authentication.' });
  return null;
}

function newChallenge(): string {
  return randomBytes(32).toString('base64url');
}

function b64urlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const buf = Buffer.from(value, 'base64url');
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

function decodeClientData(clientDataJSON: string): { challenge: string; type: string } | null {
  try {
    const parsed = JSON.parse(Buffer.from(clientDataJSON, 'base64url').toString('utf8'));
    if (typeof parsed?.challenge !== 'string') return null;
    return { challenge: parsed.challenge, type: parsed.type };
  } catch {
    return null;
  }
}

/**
 * Start a WebAuthn registration (enrollment). Returns PublicKeyCredentialCreationOptions
 * and persists the challenge so the verify step can be matched against it.
 */
router.post('/mfa/webauthn/register/options', async (req, res) => {
  const auth = requireUser(req, res);
  if (!auth) return;

  const parsed = z.object({
    deviceLabel: z.string().max(128).optional(),
    userName: z.string().max(255).optional(),
    displayName: z.string().max(255).optional(),
  }).safeParse(req.body ?? {});
  const deviceLabel = parsed.success && parsed.data.deviceLabel?.trim() ? parsed.data.deviceLabel.trim() : 'Passkey';
  const userName = parsed.success && parsed.data.userName?.trim() ? parsed.data.userName.trim() : auth.userId;
  const displayName = parsed.success && parsed.data.displayName?.trim() ? parsed.data.displayName.trim() : userName;

  const existing = await listWebAuthnCredentials(auth.userId);
  const excludeCredentials = existing.map((c) => ({
    id: c.credentialId,
    type: 'public-key' as const,
    transports: c.transports as any,
  }));

  const challenge = newChallenge();
  const options = await generateRegistrationOptions({
    rpName: config.rpName,
    rpID: getRpId(),
    userName,
    userDisplayName: displayName,
    userID: Buffer.from(auth.userId, 'utf8'),
    challenge,
    excludeCredentials,
    authenticatorSelection: {
      residentKey: 'required',
      requireResidentKey: true,
      userVerification: 'preferred',
    },
  });

  await createMfaChallenge(challenge, 'registration', auth.userId, { deviceLabel, username: userName });

  res.json(options);
});

const registrationResponseSchema = z.object({
  id: z.string().min(1),
  rawId: z.string().min(1),
  type: z.literal('public-key'),
  clientExtensionResults: z.record(z.any()).optional(),
  response: z.object({
    clientDataJSON: z.string().min(1),
    attestationObject: z.string().min(1),
    transports: z.array(z.string()).optional(),
  }),
});

/** Verify a WebAuthn attestation and store the credential. */
router.post('/mfa/webauthn/register', async (req, res) => {
  const auth = requireUser(req, res);
  if (!auth) return;

  const parsed = z.object({
    response: registrationResponseSchema,
    deviceLabel: z.string().max(128).optional(),
  }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'invalid_request', error_description: 'Invalid registration response.' });
    return;
  }

  const clientData = decodeClientData(parsed.data.response.response.clientDataJSON);
  if (!clientData || clientData.type !== 'webauthn.create') {
    res.status(400).json({ error: 'invalid_response', error_description: 'Malformed client data.' });
    return;
  }

  const challenge = await consumeMfaChallenge(clientData.challenge, 'registration', auth.userId);
  if (!challenge) {
    res.status(400).json({ error: 'invalid_challenge', error_description: 'Registration challenge is invalid or expired.' });
    return;
  }

  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response: parsed.data.response as any,
      expectedChallenge: clientData.challenge,
      expectedOrigin: getExpectedOrigins(),
      expectedRPID: getRpId(),
      requireUserVerification: false,
    });
  } catch (err: any) {
    res.status(400).json({ error: 'verification_failed', error_description: err?.message ?? 'Registration verification failed.' });
    return;
  }

  if (!verification.verified || !verification.registrationInfo) {
    res.status(400).json({ error: 'verification_failed', error_description: 'Registration could not be verified.' });
    return;
  }

  const credentialId = verification.registrationInfo.credential.id;
  const publicKey = Buffer.from(verification.registrationInfo.credential.publicKey).toString('base64url');
  const transports = parsed.data.response.response.transports ?? [];
  const deviceLabel = parsed.data.deviceLabel?.trim() || (challenge.payload?.deviceLabel as string) || 'Passkey';

  const credential = await createWebAuthnCredential(auth.userId, credentialId, publicKey, deviceLabel, transports);

  // Rebuild full MFA methods list so enrolling an additional passkey preserves existing passkeys
  const [totp, allWebAuthn] = await Promise.all([
    listTotpMethods(auth.userId),
    listWebAuthnCredentials(auth.userId),
  ]);
  const methods = [
    ...totp.filter((t) => t.verified).map((t) => ({ type: 'totp', id: t.id, name: t.name, createdAt: t.createdAt })),
    ...allWebAuthn.map((c) => ({ type: 'webauthn', id: c.id, name: c.deviceLabel, createdAt: c.createdAt })),
  ];
  await setUserMfaState(auth.userId, true, methods);

  void audit({ eventType: 'mfa.webauthn_enrolled', userId: auth.userId, tenantId: auth.tenantId, metadata: { credentialId } });
  res.status(201).json({ ok: true, id: credential.id, name: deviceLabel });
});

/**
 * Start a WebAuthn assertion (login challenge). Returns PublicKeyCredentialRequestOptions
 * scoped to the user's registered credentials and persists the challenge.
 */
router.post('/mfa/webauthn/authenticate/options', async (req, res) => {
  const auth = requireUser(req, res);
  if (!auth) return;

  const credentials = await listWebAuthnCredentials(auth.userId);
  const allowCredentials = credentials.map((c) => ({
    id: c.credentialId,
    type: 'public-key' as const,
    transports: c.transports as any,
  }));

  const challenge = newChallenge();
  const options = await generateAuthenticationOptions({
    rpID: getRpId(),
    allowCredentials,
    challenge,
    userVerification: 'preferred',
  });

  await createMfaChallenge(challenge, 'authentication', auth.userId, { username: auth.userId });

  res.json(options);
});

const authenticationResponseSchema = z.object({
  id: z.string().min(1),
  rawId: z.string().min(1),
  type: z.literal('public-key'),
  clientExtensionResults: z.record(z.any()).optional(),
  response: z.object({
    clientDataJSON: z.string().min(1),
    authenticatorData: z.string().min(1),
    signature: z.string().min(1),
    userHandle: z.string().optional(),
  }),
});

/** Verify a WebAuthn assertion against a stored credential. */
router.post('/mfa/webauthn/authenticate', async (req, res) => {
  const auth = requireUser(req, res);
  if (!auth) return;

  const parsed = z.object({ response: authenticationResponseSchema }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'invalid_request', error_description: 'Invalid assertion response.' });
    return;
  }

  const clientData = decodeClientData(parsed.data.response.response.clientDataJSON);
  if (!clientData || clientData.type !== 'webauthn.get') {
    res.status(400).json({ error: 'invalid_response', error_description: 'Malformed client data.' });
    return;
  }

  const stored = await getWebAuthnCredential(parsed.data.response.id, auth.userId);
  if (!stored) {
    res.status(404).json({ error: 'credential_not_found', error_description: 'This credential is not registered to your account.' });
    return;
  }

  const challenge = await consumeMfaChallenge(clientData.challenge, 'authentication', auth.userId);
  if (!challenge) {
    res.status(400).json({ error: 'invalid_challenge', error_description: 'Authentication challenge is invalid or expired.' });
    return;
  }

  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response: parsed.data.response as any,
      expectedChallenge: clientData.challenge,
      expectedOrigin: getExpectedOrigins(),
      expectedRPID: getRpId(),
      credential: {
        id: stored.credentialId,
        publicKey: b64urlToBytes(stored.publicKey),
        counter: stored.counter,
      },
      requireUserVerification: false,
    });
  } catch (err: any) {
    res.status(400).json({ error: 'verification_failed', error_description: err?.message ?? 'Assertion verification failed.' });
    return;
  }

  if (!verification.verified) {
    res.status(400).json({ error: 'verification_failed', error_description: 'Assertion could not be verified.' });
    return;
  }

  await updateCredentialCounter(stored.id, auth.userId, verification.authenticationInfo.newCounter);

  void audit({ eventType: 'mfa.webauthn_verified', userId: auth.userId, tenantId: auth.tenantId, metadata: { credentialId: stored.credentialId } });
  res.json({ ok: true, method: 'webauthn' });
});

/**
 * Passwordless Passkey Sign-In (Step 1): generate discoverable credential
 * authentication options (empty allowCredentials, userVerification required).
 */
router.post('/mfa/webauthn/login/options', async (_req, res) => {
  const challenge = newChallenge();
  const options = await generateAuthenticationOptions({
    rpID: getRpId(),
    allowCredentials: [],
    challenge,
    userVerification: 'required',
  });

  await createMfaChallenge(challenge, 'authentication', undefined, { mode: 'passwordless' });
  res.json(options);
});

/**
 * Passwordless Passkey Sign-In (Step 2): verify a discoverable credential
 * assertion with mandatory user verification and return the authenticated userId.
 */
router.post('/mfa/webauthn/login', async (req, res) => {
  const parsed = z.object({ response: authenticationResponseSchema }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'invalid_request', error_description: 'Invalid passkey assertion.' });
    return;
  }

  const clientData = decodeClientData(parsed.data.response.response.clientDataJSON);
  if (!clientData || clientData.type !== 'webauthn.get') {
    res.status(400).json({ error: 'invalid_response', error_description: 'Malformed client data.' });
    return;
  }

  const stored = await getWebAuthnCredentialById(parsed.data.response.id);
  if (!stored) {
    res.status(401).json({ error: 'credential_not_found', error_description: 'No Playsole One account matches this passkey.' });
    return;
  }

  // If authenticator returned a userHandle, ensure it matches the stored credential owner
  if (parsed.data.response.response.userHandle) {
    const decodedHandle = Buffer.from(parsed.data.response.response.userHandle, 'base64url').toString('utf8');
    if (decodedHandle && decodedHandle !== stored.userId) {
      res.status(401).json({ error: 'verification_failed', error_description: 'Passkey user mismatch.' });
      return;
    }
  }

  const challenge = await consumeMfaChallenge(clientData.challenge, 'authentication');
  if (!challenge) {
    res.status(400).json({ error: 'invalid_challenge', error_description: 'Passkey sign-in challenge expired. Please try again.' });
    return;
  }

  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response: parsed.data.response as any,
      expectedChallenge: clientData.challenge,
      expectedOrigin: getExpectedOrigins(),
      expectedRPID: getRpId(),
      credential: {
        id: stored.credentialId,
        publicKey: b64urlToBytes(stored.publicKey),
        counter: stored.counter,
      },
      requireUserVerification: true,
    });
  } catch (err: any) {
    res.status(400).json({ error: 'verification_failed', error_description: err?.message ?? 'Passkey verification failed.' });
    return;
  }

  if (!verification.verified) {
    res.status(400).json({ error: 'verification_failed', error_description: 'Passkey could not be verified.' });
    return;
  }

  await updateCredentialCounter(stored.id, stored.userId, verification.authenticationInfo.newCounter);

  const { data: userRow } = await getSupabase()
    .from('users')
    .select('tenant_id')
    .eq('id', stored.userId)
    .maybeSingle();
  const tenantId = (userRow as any)?.tenant_id ?? '00000000-0000-0000-0000-000000000001';

  void audit({
    eventType: 'mfa.webauthn_passwordless_login',
    userId: stored.userId,
    tenantId,
    metadata: { credentialId: stored.credentialId },
  });
  res.json({ ok: true, userId: stored.userId, tenantId, method: 'webauthn' });
});

/** Remove a WebAuthn credential. */
router.delete('/mfa/webauthn/:id', async (req, res) => {
  const auth = requireUser(req, res);
  if (!auth) return;

  const removed = await deleteWebAuthnCredential(req.params.id, auth.userId);
  if (!removed) {
    res.status(404).json({ error: 'not_found', error_description: 'Credential not found.' });
    return;
  }

  const [totp, remainingWebAuthn] = await Promise.all([
    listTotpMethods(auth.userId),
    listWebAuthnCredentials(auth.userId),
  ]);
  const verifiedTotp = totp.filter((t) => t.verified);
  const hasRemainingPrimary = verifiedTotp.length > 0 || remainingWebAuthn.length > 0;
  const methods = [
    ...verifiedTotp.map((t) => ({ type: 'totp', id: t.id, name: t.name, createdAt: t.createdAt })),
    ...remainingWebAuthn.map((c) => ({ type: 'webauthn', id: c.id, name: c.deviceLabel, createdAt: c.createdAt })),
  ];
  await setUserMfaState(auth.userId, hasRemainingPrimary, methods);
  if (!hasRemainingPrimary) {
    await deleteBackupCodes(auth.userId).catch(() => {});
  }

  void audit({ eventType: 'mfa.webauthn_removed', userId: auth.userId, tenantId: auth.tenantId });
  res.status(204).end();
});

export { router as webauthnRouter };