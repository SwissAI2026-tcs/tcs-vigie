import { describe, expect, it } from 'vitest';
import {
  base64Encode,
  feedPublicKey,
  feedPublicKeyConfigured,
  isFeedNewerOrEqual,
  isThreatFeedPayload,
  verifyFeedEnvelope,
  type FeedEnvelope,
  type ThreatFeedPayload,
} from '../src/lib/feedCrypto';

const enc = new TextEncoder();

function b64(bytes: Uint8Array): string {
  return base64Encode(bytes);
}

function b64encodeText(text: string): string {
  return b64(enc.encode(text));
}

function samplePayload(generatedAt = '2026-12-05T00:00:00.000Z'): ThreatFeedPayload {
  return {
    generatedAt,
    providerAlerts: [
      {
        id: 'alert-1',
        provider_name: 'provider-x',
        match_type: 'domain',
        match_value: 'scam.example',
        region: 'zurich',
        severity: 'high',
        reason: 'known phishing kit',
        expires_at: '2027-01-01T00:00:00.000Z',
        active: true,
      },
    ],
    radarThreats: [
      {
        artifactHash: 'abc123',
        artifactKind: 'qr_bill',
        region: 'vaud',
        reportCount: 7,
        lastReportedAt: '2026-12-04T00:00:00.000Z',
        summary: 'clustered reports',
      },
    ],
  };
}

async function makeKeyPair() {
  const pair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  );
  const spki = await crypto.subtle.exportKey('spki', pair.publicKey);
  return { pair, publicKeyB64: b64(new Uint8Array(spki)) };
}

async function signPayload(
  pair: CryptoKeyPair,
  payload: ThreatFeedPayload | unknown,
): Promise<FeedEnvelope> {
  const data = enc.encode(typeof payload === 'string' ? payload : JSON.stringify(payload));
  // WebCrypto ECDSA signatures are IEEE-P1363 r||s — the envelope format.
  const signature = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, data),
  );
  return { payload: b64(data), signature: b64(signature) };
}

describe('verifyFeedEnvelope', () => {
  it('accepts a validly signed envelope and returns the payload', async () => {
    const { pair, publicKeyB64 } = await makeKeyPair();
    const payload = samplePayload();
    const envelope = await signPayload(pair, payload);

    const verified = await verifyFeedEnvelope(envelope, publicKeyB64);
    expect(verified).toEqual(payload);
  });

  it('rejects missing or empty envelope fields', async () => {
    const { publicKeyB64 } = await makeKeyPair();
    await expect(verifyFeedEnvelope({ payload: '', signature: '' }, publicKeyB64)).rejects.toThrow(
      'feed signature missing',
    );
    await expect(
      verifyFeedEnvelope({ payload: 'abc', signature: '' } as FeedEnvelope, publicKeyB64),
    ).rejects.toThrow('feed signature missing');
    await expect(
      verifyFeedEnvelope({ payload: '', signature: 'abc' } as FeedEnvelope, publicKeyB64),
    ).rejects.toThrow('feed signature missing');
  });

  it('rejects a tampered payload', async () => {
    const { pair, publicKeyB64 } = await makeKeyPair();
    const envelope = await signPayload(pair, samplePayload());

    const bytes = Uint8Array.from(atob(envelope.payload), (c) => c.charCodeAt(0));
    const text = new TextDecoder().decode(bytes);
    const tampered = b64encodeText(text.replace('provider-x', 'evil-provider'));

    await expect(
      verifyFeedEnvelope({ payload: tampered, signature: envelope.signature }, publicKeyB64),
    ).rejects.toThrow('feed signature invalid');
  });

  it('rejects a feed signed with a different key', async () => {
    const signer = await makeKeyPair();
    const verifier = await makeKeyPair();
    const envelope = await signPayload(signer.pair, samplePayload());

    await expect(verifyFeedEnvelope(envelope, verifier.publicKeyB64)).rejects.toThrow(
      'feed signature invalid',
    );
  });

  it('rejects a malformed public key', async () => {
    const { pair } = await makeKeyPair();
    const envelope = await signPayload(pair, samplePayload());
    await expect(verifyFeedEnvelope(envelope, '')).rejects.toThrow();
    await expect(verifyFeedEnvelope(envelope, '!!!not-base64!!!')).rejects.toThrow();
  });

  it('rejects a correctly signed payload with the wrong shape', async () => {
    const { pair, publicKeyB64 } = await makeKeyPair();
    const envelope = await signPayload(pair, { foo: 'bar' });
    await expect(verifyFeedEnvelope(envelope, publicKeyB64)).rejects.toThrow('feed shape invalid');
  });

  it('rejects a signed payload that is not valid JSON', async () => {
    const { pair, publicKeyB64 } = await makeKeyPair();
    const envelope = await signPayload(pair, '{not json');
    await expect(verifyFeedEnvelope(envelope, publicKeyB64)).rejects.toThrow('feed payload invalid');
  });
});

describe('isThreatFeedPayload', () => {
  it('accepts a minimal valid payload', () => {
    expect(
      isThreatFeedPayload({ generatedAt: '2026-12-05T00:00:00Z', providerAlerts: [], radarThreats: [] }),
    ).toBe(true);
  });

  it('rejects bad shapes', () => {
    expect(isThreatFeedPayload(null)).toBe(false);
    expect(isThreatFeedPayload({})).toBe(false);
    expect(isThreatFeedPayload({ generatedAt: 'not a date', providerAlerts: [], radarThreats: [] })).toBe(false);
    expect(isThreatFeedPayload({ generatedAt: '2026-12-05T00:00:00Z', providerAlerts: 'x', radarThreats: [] })).toBe(false);
    expect(
      isThreatFeedPayload({
        generatedAt: '2026-12-05T00:00:00Z',
        providerAlerts: [{ id: 1 }],
        radarThreats: [],
      }),
    ).toBe(false);
    expect(
      isThreatFeedPayload({
        generatedAt: '2026-12-05T00:00:00Z',
        providerAlerts: [],
        radarThreats: [{ artifactHash: 'x' }],
      }),
    ).toBe(false);
  });
});

describe('isFeedNewerOrEqual — rollback protection', () => {
  const feed = (generatedAt: string) => ({ generatedAt });
  const stored = feed('2026-12-05T00:00:00Z');

  it('accepts anything when nothing is stored', () => {
    expect(isFeedNewerOrEqual(feed('2020-01-01T00:00:00Z'), null)).toBe(true);
  });

  it('rejects older feeds and accepts equal or newer ones', () => {
    expect(isFeedNewerOrEqual(feed('2026-12-04T00:00:00Z'), stored)).toBe(false);
    expect(isFeedNewerOrEqual(feed('2026-12-05T00:00:00Z'), stored)).toBe(true);
    expect(isFeedNewerOrEqual(feed('2026-12-06T00:00:00Z'), stored)).toBe(true);
  });

  it('fails closed on unparseable dates', () => {
    expect(isFeedNewerOrEqual(feed('garbage'), stored)).toBe(false);
    expect(isFeedNewerOrEqual(feed('2026-12-06T00:00:00Z'), feed('garbage'))).toBe(false);
  });
});

describe('build-time public key handling', () => {
  it('has no bundled fallback: unconfigured env yields no key', () => {
    // VITE_FEED_PUBLIC_KEY is not set under vitest — verification must be
    // unavailable rather than silently using a dev key.
    expect(feedPublicKey()).toBe('');
    expect(feedPublicKeyConfigured()).toBe(false);
  });

  it('base64Encode round-trips arbitrary bytes', () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 255, 128, 64]);
    const encoded = base64Encode(bytes);
    const decoded = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    expect([...decoded]).toEqual([...bytes]);
  });
});
