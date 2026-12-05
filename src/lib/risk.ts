import type { QrBillResult } from './qrBill';
import type { UrlCheckResult } from './urlCheck';

export type RiskTier = 'low' | 'uncertain' | 'high';

export type CheckKind = 'qr_bill' | 'parking_url' | 'url' | 'sms' | 'voice' | 'text';

export interface AnalyzeInput {
  kind: CheckKind;
  qrBill?: QrBillResult | null;
  url?: UrlCheckResult | null;
  aiFlags?: string[];
  forensicFlags?: string[];
  providerAlertSeverities?: ('info' | 'warning' | 'high')[];
  expectingPayment?: boolean | null;
  radarHits?: number;
}

export interface RiskReason {
  id: string;
  severity: 'high' | 'medium' | 'low' | 'good';
}

export interface RiskResult {
  tier: RiskTier;
  reasons: RiskReason[];
}

const STRONG_FLAGS = new Set(['iban_bad', 'qrr_bad', 'qrr_missing', 'iban_foreign', 'brand_lookalike', 'domain_unknown', 'url_invalid', 'mismatch_context_no', 'creditor_iban_mismatch', 'homoglyph', 'domain_similarity', 'text_urgency', 'text_payment_pressure', 'prompt_injection', 'qr_ref_on_normal_iban', 'qr_iban_currency', 'qr_ref_missing', 'scor_invalid', 'non_reference', 'contact_domain_scam']);
const MEDIUM_FLAGS = new Set(['qr_invalid', 'modified_after_creation', 'suspicious_producer', 'pdf_eof_revisions', 'pdf_producer_mismatch', 'contact_domain_lookalike', 'amount_high', 'currency_bad', 'qrr_format', 'no_https', 'shortener', 'odd_port', 'payee_missing', 'creditor_foreign', 'iban_format', 'ai_urgency', 'ai_payment_request', 'ai_generic', 'radar_k3', 'iid_unknown', 'amount_outlier', 'qrr_country_mismatch', 'entropy_high', 'zone_mismatch', 'provider_alert', 'hidden_chars', 'sender_domain_mismatch']);
const GOOD_FLAGS = new Set(['bank_registered']);

export const BROKEN_QR_BILL_FLAGS = new Set([
  'iban_bad',
  'iban_foreign',
  'qr_ref_on_normal_iban',
  'qrr_bad',
  'qrr_missing',
  'qr_iban_currency',
  'qr_ref_missing',
  'scor_invalid',
  'non_reference',
]);

export function hasBrokenQrBillFlag(qrBill?: QrBillResult | null): boolean {
  return !!qrBill?.flags.some((f) => BROKEN_QR_BILL_FLAGS.has(f.id));
}

export function assessRisk(input: AnalyzeInput): RiskResult {
  const reasons: RiskReason[] = [];

  const flagIds: string[] = [
    ...(input.qrBill?.flags.map((f) => f.id) || []),
    ...(input.url?.flags.map((f) => f.id) || []),
    ...(input.aiFlags || []),
    ...(input.forensicFlags || []),
  ];

  // Admin-issued temporary provider alerts (PRD FR-5.4): a high-severity alert
  // counts as strong, warning as medium, info as low.
  let providerAlertHigh = false;
  for (const sev of input.providerAlertSeverities || []) {
    if (sev === 'high') {
      providerAlertHigh = true;
      reasons.push({ id: 'provider_alert', severity: 'high' });
    } else if (sev === 'warning') reasons.push({ id: 'provider_alert', severity: 'medium' });
    else reasons.push({ id: 'provider_alert', severity: 'low' });
  }

  if (input.radarHits && input.radarHits >= 3) reasons.push({ id: 'radar_k3', severity: 'high' });

  for (const id of flagIds) {
    if (STRONG_FLAGS.has(id)) reasons.push({ id, severity: 'high' });
    else if (MEDIUM_FLAGS.has(id)) reasons.push({ id, severity: 'medium' });
    else if (GOOD_FLAGS.has(id)) reasons.push({ id, severity: 'good' });
    else reasons.push({ id, severity: 'low' });
  }

  const brokenQrBill = input.kind === 'qr_bill' && hasBrokenQrBillFlag(input.qrBill);

  if (input.expectingPayment === false) {
    reasons.push({ id: 'mismatch_context_no', severity: 'high' });
  } else if (input.expectingPayment === null && !brokenQrBill) {
    reasons.push({ id: 'missing_context', severity: 'medium' });
  } else if (input.expectingPayment === true && reasons.length === 0) {
    reasons.push({ id: 'context_ok', severity: 'good' });
  }

  if (input.qrBill?.fields.ibanValid && !reasons.some((r) => r.severity === 'high' || r.severity === 'medium')) {
    reasons.push({ id: 'qr_structural_ok', severity: 'good' });
  }
  if (input.url?.onAllowlist && !reasons.some((r) => r.id === 'domain_unknown' || r.id === 'brand_lookalike')) {
    reasons.push({ id: 'domain_allowlisted', severity: 'good' });
  }

  const high = reasons.filter((r) => r.severity === 'high').length;
  const medium = reasons.filter((r) => r.severity === 'medium').length;

  let tier: RiskTier;
  if (providerAlertHigh || brokenQrBill || high >= 2 || (high >= 1 && medium >= 1)) tier = 'high';
  else if (high === 1 || medium >= 1) tier = 'uncertain';
  else tier = 'low';

  return { tier, reasons };
}

export function nextSteps(tier: RiskTier, kind: CheckKind): string[] {
  switch (tier) {
    case 'high':
      return kind === 'qr_bill'
        ? ['stop_pay_call_bank', 'do_not_use_number_on_bill', 'keep_document']
        : kind === 'parking_url' || kind === 'url'
          ? ['stop_do_not_open', 'type_official_site_manually', 'report_to_tcs']
          : ['stop_do_not_reply', 'do_not_call_number_in_message', 'report_to_tcs'];
    case 'uncertain':
      return kind === 'qr_bill'
        ? ['compare_with_original_invoice', 'call_provider_official_number', 'ask_trusted_person']
        : ['verify_official_channel', 'ask_trusted_person', 'wait_before_paying'];
    default:
      return ['still_verify_recipient', 'stay_alert_amount'];
  }
}
