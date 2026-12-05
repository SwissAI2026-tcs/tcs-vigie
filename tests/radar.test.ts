import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installMemoryStorage } from './helpers';

const rpcMock = vi.fn();

vi.mock('../src/lib/supabase', () => ({
  supabaseConfigured: true,
  supabase: {
    rpc: rpcMock,
  },
}));

import { submitReport } from '../src/lib/radar';

describe('submitReport', () => {
  beforeEach(() => {
    installMemoryStorage();
    rpcMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uses the 10-argument RPC with p_reporter_key when available', async () => {
    rpcMock.mockResolvedValueOnce({ data: 'hash123', error: null });

    const res = await submitReport({
      kind: 'url',
      rootDomain: 'parking-scam.example',
      region: 'vaud',
      risk: 'high',
    });

    expect(res).toEqual({ ok: true, hash: 'hash123' });
    expect(rpcMock).toHaveBeenCalledTimes(1);
    expect(rpcMock).toHaveBeenCalledWith(
      'submit_scam_report',
      expect.objectContaining({
        p_kind: 'url',
        p_root_domain: 'parking-scam.example',
        p_region: 'vaud',
        p_risk: 'high',
        p_reporter_key: expect.any(String),
      }),
    );
  });

  it('falls back to the 9-argument RPC when p_reporter_key migration is not yet applied (PGRST202)', async () => {
    rpcMock
      .mockResolvedValueOnce({
        data: null,
        error: {
          code: 'PGRST202',
          message:
            'Could not find the function public.submit_scam_report(..., p_reporter_key, ...) in the schema cache',
        },
      })
      .mockResolvedValueOnce({ data: 'hash999', error: null });

    const res = await submitReport({
      kind: 'qr_bill',
      iban: 'DE89370400440532013000',
      creditorName: 'Muster Garage AG',
      region: 'vaud',
      risk: 'high',
    });

    expect(res).toEqual({ ok: true, hash: 'hash999' });
    expect(rpcMock).toHaveBeenCalledTimes(2);
    const secondCallParams = rpcMock.mock.calls[1][1] as Record<string, unknown>;
    expect(secondCallParams).not.toHaveProperty('p_reporter_key');
    expect(secondCallParams).toMatchObject({
      p_kind: 'qr_bill',
      p_region: 'vaud',
      p_risk: 'high',
    });
  });

  it('does not retry on unrelated RPC errors', async () => {
    rpcMock.mockResolvedValueOnce({
      data: null,
      error: { code: 'P0001', message: 'invalid_kind' },
    });

    const res = await submitReport({
      kind: 'url',
      rootDomain: 'bad.example',
      region: 'vaud',
      risk: 'high',
    });

    expect(res).toEqual({ ok: false, error: 'invalid_kind' });
    expect(rpcMock).toHaveBeenCalledTimes(1);
  });
});
