import { describe, expect, it } from 'vitest';
import { BROKEN_QR_BILL_FLAGS, assessRisk, hasBrokenQrBillFlag, nextSteps } from '../src/lib/risk';
import type { AnalyzeInput, RiskResult } from '../src/lib/risk';
import type { QrBillResult } from '../src/lib/qrBill';

function risk(partial: Partial<AnalyzeInput>): RiskResult {
  return assessRisk({ kind: 'url', expectingPayment: true, ...partial });
}

function severityOf(result: RiskResult, id: string) {
  return result.reasons.find((r) => r.id === id)?.severity;
}

describe('assessRisk — flag → severity mapping', () => {
  it('maps STRONG flags to high severity', () => {
    const r = risk({ aiFlags: ['iban_bad', 'homoglyph', 'domain_similarity'] });
    for (const id of ['iban_bad', 'homoglyph', 'domain_similarity']) {
      expect(severityOf(r, id)).toBe('high');
    }
    expect(r.tier).toBe('high');
  });

  it('maps MEDIUM flags to medium severity', () => {
    const r = risk({ forensicFlags: ['qr_invalid', 'entropy_high', 'iid_unknown'] });
    for (const id of ['qr_invalid', 'entropy_high', 'iid_unknown']) {
      expect(severityOf(r, id)).toBe('medium');
    }
    expect(r.tier).toBe('uncertain');
  });

  it('maps GOOD flags to good severity', () => {
    const r = risk({ forensicFlags: ['bank_registered'] });
    expect(severityOf(r, 'bank_registered')).toBe('good');
    expect(r.tier).toBe('low');
  });

  it('treats unmapped flags as low severity', () => {
    const r = risk({ aiFlags: ['some_unknown_flag'] });
    expect(severityOf(r, 'some_unknown_flag')).toBe('low');
    expect(r.tier).toBe('low');
  });
});

describe('assessRisk — tier thresholds', () => {
  it('single medium flag → uncertain', () => {
    expect(risk({ forensicFlags: ['amount_outlier'] }).tier).toBe('uncertain');
  });

  it('single high flag → uncertain', () => {
    expect(risk({ aiFlags: ['iban_bad'] }).tier).toBe('uncertain');
  });

  it('two high flags → high', () => {
    expect(risk({ aiFlags: ['iban_bad', 'url_invalid'] }).tier).toBe('high');
  });

  it('one high + one medium → high', () => {
    expect(risk({ aiFlags: ['iban_bad'], forensicFlags: ['entropy_high'] }).tier).toBe('high');
  });

  it('no flags → low with context_ok good reason', () => {
    const r = risk({});
    expect(r.tier).toBe('low');
    expect(severityOf(r, 'context_ok')).toBe('good');
  });

  it('expectingPayment=false adds a high mismatch_context_no reason', () => {
    // A lone high reason stays 'uncertain' per the tier thresholds.
    const r = risk({ expectingPayment: false });
    expect(severityOf(r, 'mismatch_context_no')).toBe('high');
    expect(r.tier).toBe('uncertain');
    // Combined with a medium flag it crosses into 'high'.
    expect(risk({ expectingPayment: false, forensicFlags: ['entropy_high'] }).tier).toBe('high');
  });

  it('expectingPayment=null adds a medium reason → uncertain', () => {
    const r = risk({ expectingPayment: null });
    expect(r.tier).toBe('uncertain');
    expect(severityOf(r, 'missing_context')).toBe('medium');
  });

  it('radarHits >= 3 emits a high radar_k3 reason', () => {
    // A lone high reason stays 'uncertain'; with a medium flag it is 'high'.
    const r = risk({ radarHits: 3 });
    expect(severityOf(r, 'radar_k3')).toBe('high');
    expect(r.tier).toBe('uncertain');
    expect(risk({ radarHits: 3, forensicFlags: ['entropy_high'] }).tier).toBe('high');
    expect(risk({ radarHits: 2 }).tier).toBe('low');
  });

  it('broken QR-bill rule triggers immediate high risk even with a single flag and no context', () => {
    const makeBill = (flagId: string): QrBillResult => ({
      kind: 'qr_bill',
      fields: {
        iban: 'CH4431999123000889012',
        ibanValid: true,
        isQrIban: true,
        addressType: 'S',
        refType: 'NON',
        qrReferenceValid: false,
        creditorName: 'Test AG',
        creditorCountry: 'CH',
        amount: 100,
        currency: 'CHF',
        billInformation: '',
      },
      flags: [{ id: flagId, severity: 'high' }],
      raw: 'SPC',
    });

    for (const id of BROKEN_QR_BILL_FLAGS) {
      const bill = makeBill(id);
      expect(hasBrokenQrBillFlag(bill)).toBe(true);

      const immediate = assessRisk({ kind: 'qr_bill', qrBill: bill, expectingPayment: null });
      expect(immediate.tier).toBe('high');
      expect(immediate.reasons.some((r) => r.id === 'missing_context')).toBe(false);

      const expectedYes = assessRisk({ kind: 'qr_bill', qrBill: bill, expectingPayment: true });
      expect(expectedYes.tier).toBe('high');
    }
  });

  it('unparseable qr_invalid-only QR-bill stays uncertain rather than high', () => {
    const bill: QrBillResult = {
      kind: 'qr_bill',
      fields: {
        iban: '',
        ibanValid: false,
        isQrIban: false,
        addressType: '',
        refType: '',
        qrReferenceValid: null,
        creditorName: '',
        creditorCountry: '',
        amount: null,
        currency: '',
        billInformation: '',
      },
      flags: [{ id: 'qr_invalid', severity: 'medium' }],
      raw: 'SPC\nbad',
    };
    expect(hasBrokenQrBillFlag(bill)).toBe(false);
    expect(assessRisk({ kind: 'qr_bill', qrBill: bill, expectingPayment: null }).tier).toBe('uncertain');
  });

  it('provider alert severities map high/warning/info', () => {
    const r = assessRisk({
      kind: 'url',
      expectingPayment: true,
      providerAlertSeverities: ['high', 'warning', 'info'],
    });
    expect(r.tier).toBe('high');
    const provider = r.reasons.filter((x) => x.id === 'provider_alert');
    expect(provider.map((x) => x.severity)).toEqual(['high', 'medium', 'low']);
  });
});

describe('nextSteps', () => {
  it('returns tier-appropriate guidance', () => {
    expect(nextSteps('high', 'qr_bill')).toContain('stop_pay_call_bank');
    expect(nextSteps('high', 'parking_url')).toContain('report_to_tcs');
    expect(nextSteps('uncertain', 'sms')).toContain('verify_official_channel');
    expect(nextSteps('low', 'url')).toContain('still_verify_recipient');
  });
});
