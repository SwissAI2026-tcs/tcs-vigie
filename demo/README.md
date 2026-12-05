# Demo set: synthetic bills and parking QR codes

All files are synthetic specimens: fictional companies, fictional payer (Anna Muster), published example IBANs only, and `.example` domains that lead nowhere. Each page carries "DEMO / SPECIMEN".

| File | Scenario | Expected result |
| --- | --- | --- |
| demo-01-clean-bill.pdf | Valid bill, IBAN CH56 0483 5012 3456 7800 9, SCOR reference RF18 5390 0754 7034 | No warning |
| demo-02-qr-iban-without-qr-reference.pdf | QR-IBAN CH44 3199 9123 0008 8901 2 with reference type NON | Red: QR-IBAN requires a QR reference |
| demo-03-iban-in-scam-feed.pdf | Same bill, IBAN swapped to CH58 0079 1123 0008 8901 2, which is in the demo feed | Red: payee account reported as scam |
| demo-04-edited-after-creation.pdf | Same bill, IBAN swapped to CH93 0076 2011 6238 5295 7 by editing the PDF afterwards | Amber: document changed after it was created |
| demo-05-parking-legit.pdf | ParkLéman sign, `https://pay.parkleman.example/z/LS-12` | No warning |
| demo-06-parking-lookalike-sticker.pdf | Sticker over the sign, `https://parkleman-pay.example/z/LS-12` | Red: look-alike domain reported as scam |
| demo-07-lookalike-contact-domain.pdf | Scammer-made copy of the bill: contact email and website on `mobileprovider-billing.example`, IBAN swapped to CH93 0076 2011 6238 5295 7 (not in the feed) | Red: contact domain reported as scam (amber from the look-alike check alone) |

## PDF metadata

Every file has, in the document information dictionary:

- `/Title`, `/Author`, `/Subject`, `/Creator`, `/Producer`, `/CreationDate`, `/ModDate`
- `/Keywords`: `DEMO; SPECIMEN; synthetic; TCS Vigie; QR Catch; hackathon`
- Custom keys `/Specimen` = `true` and `/SpecimenNote`

XMP metadata mirrors the standard fields.

All seven files show the neutral **Demo specimen** badge on their result. The
badge never changes the verdict; demo-04's result is amber because of its edit
evidence, not because of the badge.

The result screens use the same warning language as every check: demo-01 and
demo-05 show the calm **No warning found**, demo-04 shows the amber **Check
before paying** banner, and the other demo bills or parking QR codes show the
red **Do not pay this bill** or **Do not pay with this QR code** headline with a
stop icon. The stop/warning icon and headline carry the meaning without colour,
so the three outcomes remain distinguishable with sound off and in greyscale.

### Edit evidence in demo-04

| Signal | Value |
| --- | --- |
| Incremental update | Two `%%EOF` markers: the file was saved again after creation, and the original revision (with the original IBAN) is still inside |
| Dates | CreationDate 4 Dec 2026 09:00, ModDate 5 Dec 2026 02:13 |
| Producer | Info dictionary says `Generic Online PDF Editor 4.1`, XMP still says `QR Catch demo PDF engine 1.0` |
| Creator | Unchanged: `QR Catch demo invoicing 1.0` |

The other six files have one revision, equal creation and modification dates, and matching Info and XMP producers.

## Demo feed entries

Add to the signed demo feed in whatever form the feed uses:

- IBAN `CH5800791123000889012`: invoice fraud, 4 reports, canton VD
- Domain `parkleman-pay.example`: parking QR fraud, 7 reports, canton VD
- Domain `mobileprovider-billing.example`: invoice fraud, 5 reports, canton VD
- Known company domains: `mobileprovider.example` (Mobile Phone Provider SA) and `pay.parkleman.example` (ParkLéman); both fictional

## Regenerating

`python3 make_demo.py` (needs reportlab, segno, pikepdf, pypdf). The clean bill's QR payload was checked byte for byte against the `qrbill` Python library.
