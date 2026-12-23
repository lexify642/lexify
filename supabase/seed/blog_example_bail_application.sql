-- Example blog post, saved as a DRAFT so it never goes live unreviewed.
-- Run after 0013. Then open Admin → Blog, check the text, set Status to
-- "published" and save. Use it as the pattern for every drafting post.
insert into public.lx_blog_posts (slug, title, category, status, description, keywords, related_act_id, related_section_id, body, faqs)
values (
  'bail-application-format',
  'Bail Application Format under BNSS Section 480 (with Free Draft)',
  'drafting',
  'draft',
  'Free bail application format under Section 480 BNSS (old Section 437 CrPC), with the court heading, grounds, prayer and affidavit, and a step-by-step drafting guide.',
  'bail application format, bail application format in english, regular bail application, bail application under section 480 bnss, bail application under section 437 crpc, bail petition format, jamanat application format',
  'CEN-2023-46',
  'CEN-2023-46:S480',
$md$
A bail application asks the court to release an accused person from custody while the case goes on. Since 1 July 2024 bail is governed by the **Bharatiya Nagarik Suraksha Sanhita, 2023 (BNSS)**, which replaced the Code of Criminal Procedure, 1973 (CrPC). This page gives you a ready bail application format and explains how to fill it in.

## Which section of BNSS applies?

| Situation | BNSS section | Old CrPC section |
|---|---|---|
| Bail in a bailable offence (a right) | [Section 478](/bare-acts/bharatiya-nagarik-suraksha-sanhita-2023/section-478) | Section 436 |
| Maximum detention of an undertrial | [Section 479](/bare-acts/bharatiya-nagarik-suraksha-sanhita-2023/section-479) | Section 436A |
| Regular bail in a non-bailable offence (Magistrate) | [Section 480](/bare-acts/bharatiya-nagarik-suraksha-sanhita-2023/section-480) | Section 437 |
| Anticipatory bail (before arrest) | [Section 482](/bare-acts/bharatiya-nagarik-suraksha-sanhita-2023/section-482) | Section 438 |
| Bail by the Sessions Court or High Court | [Section 483](/bare-acts/bharatiya-nagarik-suraksha-sanhita-2023/section-483) | Section 439 |

If the offence was committed before 1 July 2024, check whether the old CrPC provisions still govern the proceedings before you cite a section.

## Bail application format

```
IN THE COURT OF THE [CHIEF JUDICIAL MAGISTRATE / JUDICIAL MAGISTRATE FIRST CLASS], [CITY]

BAIL APPLICATION NO. ______ OF 20__

IN THE MATTER OF:
State (through Police Station [name])          ... Complainant / Prosecution
                    Versus
[Name of accused], aged __ years,
S/o / D/o [father's name], R/o [address]        ... Applicant / Accused

FIR No. ____ dated ______
Police Station: ______
Under Sections: ______ of the Bharatiya Nyaya Sanhita, 2023

APPLICATION FOR GRANT OF BAIL UNDER SECTION 480 OF THE
BHARATIYA NAGARIK SURAKSHA SANHITA, 2023

MOST RESPECTFULLY SHOWETH:

1. That the applicant was arrested on [date] in connection with the above FIR
   and has been in judicial custody since [date].

2. That the applicant is innocent and has been falsely implicated. [State the
   prosecution story in one or two lines and why it does not hold.]

3. That the investigation is [complete / substantially complete] and the
   applicant is no longer required for custodial interrogation.

4. That the applicant is a permanent resident of the above address, has roots
   in society and there is no likelihood of the applicant absconding.

5. That the applicant has no criminal antecedents. [Or give details.]

6. That the applicant undertakes not to tamper with evidence, not to influence
   witnesses and to appear on every date of hearing.

7. That the applicant is ready to furnish sureties to the satisfaction of this
   Hon'ble Court and abide by any condition imposed.

8. That no other bail application has been filed before any court for the same
   offence. [Or give details of earlier applications and their outcome.]

PRAYER

It is therefore most respectfully prayed that this Hon'ble Court may be pleased to:
(a) release the applicant on bail in FIR No. ____ of Police Station ______,
    on such terms and conditions as this Hon'ble Court deems fit; and
(b) pass any other order that this Hon'ble Court deems fit in the interest of justice.

Place:                                     Applicant
Date:                                      Through Counsel
                                           [Advocate's name, enrolment no.]
```

Attach an **affidavit** of the applicant (or a relative, if the applicant is in custody) supporting the facts, the **vakalatnama**, and copies of the FIR and the remand or custody order.

## How to draft it, step by step

1. **Pick the right court.** For a non-bailable offence triable by a Magistrate, file before the Magistrate under Section 480. Offences triable by the Court of Session, and applications after the Magistrate refuses, go to the Sessions Court under Section 483.
2. **Copy the FIR details exactly**: FIR number, date, police station and every section invoked.
3. **Lead with your strongest ground.** Courts look at the nature of the accusation, the punishment, the evidence, the risk of absconding and the risk of tampering.
4. **Disclose earlier bail applications.** Hiding a rejected application is a common reason for dismissal.
5. **Offer conditions** (surety, reporting to the police station, surrender of passport) to make release easier to grant.

## Grounds that commonly work

- Custody of long duration with the trial unlikely to finish soon
- Investigation complete and charge sheet filed
- Offence punishable with less than seven years
- First-time offender, fixed address, family dependants
- Accused is a woman, sick, infirm or under sixteen (the first proviso to Section 480(1) BNSS)

## Common mistakes

- Citing CrPC sections for an FIR registered under BNS / BNSS
- Not attaching the FIR and custody order
- A vague prayer that does not name the FIR and police station
$md$,
$faq$
Q: Under which section of BNSS is a regular bail application filed?
A: Before a Magistrate, a regular bail application in a non-bailable offence is filed under Section 480 of the BNSS (earlier Section 437 CrPC). Before the Sessions Court or High Court it is filed under Section 483 BNSS (earlier Section 439 CrPC).
Q: What is the difference between regular bail and anticipatory bail?
A: Regular bail is sought after arrest, to be released from custody. Anticipatory bail under Section 482 BNSS (earlier Section 438 CrPC) is sought before arrest, so that the person is released on bail if arrested.
Q: Is bail a right in a bailable offence?
A: Yes. Under Section 478 BNSS a person accused of a bailable offence must be released on bail if they are ready to give bail.
Q: What documents are attached with a bail application?
A: A supporting affidavit, the vakalatnama, a copy of the FIR, the remand or custody order, and any document that supports the grounds such as medical records.
$faq$
)
on conflict (slug) do nothing;
