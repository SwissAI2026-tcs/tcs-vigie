
# Implementation Details

## Evaluation of QR Codes

Here's how the app evaluates a QR code, step by step. There are two very different paths depending on what the code contains.

**1. Swiss QR-bills (payment codes starting with "SPC")**

The code contains a 31-line structured payment instruction. The app checks it entirely on your phone, in milliseconds, with no internet:

- **IBAN account number** — a real IBAN contains a mathematical checksum (the "mod-97" check). If the digits don't add up, the account number is fabricated or mistyped — a very strong fraud signal. The demo QR-bill fails exactly this test.
- **Swiss vs. foreign account** — a genuine Swiss QR-bill uses a Swiss (CH) or Liechtenstein (LI) account. A German (DE) or other foreign IBAN on a Swiss bill is a major red flag.
- **QR-IBAN and payment reference** — Swiss invoices use a special account range (30000–31999) that must carry a 27-digit payment reference with its own check digit. If the reference is missing or its check digit fails, the bill doesn't match how real invoices are issued.
- **Plausibility** — amount above 3,000 CHF, a currency other than CHF/EUR, or a missing beneficiary name each add suspicion.

**2. Parking and website QR codes (URLs)**

- **Allowlist check** — the web address is compared against a list of known Swiss parking and payment operators (TCS, SBB, PostFinance, Twint, major parking brands). An unknown domain is the main warning.
- **Imitation detection** — the app looks for brand words ("parking", "pay", "tcs"…) inside domains that aren't the real operator — the classic fake-sticker trick.
- **Technical signals** — missing encryption (no HTTPS), link shorteners that hide the true destination, and odd network ports each raise caution.

**3. The human factor**

After the technical scan, one question decides a lot: "Were you expecting this payment?" Answering "no" is treated as a strong fraud signal on its own.

**4. The verdict**

All signals combine into three plain tiers — Green (low), Orange (uncertain), Red (high) — with the reasons listed in everyday language, plus what to do next. Red means two or more strong indicators. The app never blocks a payment; it only advises.

**5. Community memory**

When someone reports a scam, only an anonymous fingerprint (a hash) is stored. If three or more people report the same fingerprint, it becomes a red-flag signal for everyone — that's the radar.

Side note from your admin test: the two errors in the console are normal first-run issues — one was a wrong password, the other was a password too common to be accepted (like "password123"). Pick a longer, less obvious one and sign-in will work.