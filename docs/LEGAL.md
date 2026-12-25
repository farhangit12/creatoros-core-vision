# Laws this app has to follow

Checked 2026-12-25 against public summaries, not by a lawyer. Have one read this and the Privacy and Terms pages before selling plans. The app is run by one person from India and open to anyone.

## What applies, and what the app does

| Law                                                                      | Why it matters here                                                                         | In the app                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **GDPR / UK GDPR**                                                       | People in Europe can sign up                                                                | Reasons per kind of data, rights, export, deletion and complaints on `/privacy`                                                                                                                                                   |
| **India DPDP Act 2023, Rules 2025** (main duties from about 13 May 2027) | Run from India                                                                              | Itemised notice, named contact, answer within 30 days (the law allows 90), 18+ in India                                                                                                                                           |
| **EU cookie rules (ePrivacy)**                                           | Same                                                                                        | Off until accepted, yes and no look the same, "Cookie choices" in the footer and Settings                                                                                                                                         |
| **CIPA** (California Invasion of Privacy Act)                            | AI companies process chats                                                                  | Said beside every prompt box and on `/privacy#ai`; no session recording, analytics or click trail                                                                                                                                 |
| **CalOPPA, CCPA** (California)                                           | CalOPPA has no size limit; CCPA starts at a size we are far from                            | Policy date, Do Not Track, no selling, rights                                                                                                                                                                                     |
| **COPPA and other child rules**                                          | Under 13 needs a parent's consent                                                           | 16+ (18+ in India), said before an account is made. Everyone is asked for month and year of birth before the app opens; the first answer counts, only the result is kept                                                          |
| **CAN-SPAM** (and Canada's CASL)                                         | We send email                                                                               | Account emails only, honest sender and subject, each says why it came                                                                                                                                                             |
| **EU AI Act, Article 50** (since 2 August 2026)                          | We make AI text and pictures                                                                | AI is named as AI; exported pictures carry a note in the file and an invisible pattern (`src/lib/ai-mark.ts`, `ai-watermark.ts`), the Help page has a checker, and downloaded text ends with an AI line (`text-download.ts`)      |
| **India IT Rules** (AI labels since 20 February 2026)                    | Same                                                                                        | The mark, a visible "AI-generated" label that is on by default, refusal of sexual pictures in any language and of real people shown in a misleading or hurtful way (`src/lib/ai/picture-check.ts`), a named person for complaints |
| **DMCA, TAKE IT DOWN Act, EU DSA**                                       | Aimed at sites that show people's content to others. Work here is private, so mostly not us | A way to report, with times, in the Terms                                                                                                                                                                                         |
| **ADA, European Accessibility Act**                                      | Public website                                                                              | WCAG 2.2 AA checks in CI                                                                                                                                                                                                          |
| **Consumer and auto-renewal laws, card rules (PCI DSS)**                 | Only once plans are sold                                                                    | Polar sells and takes the card; Terms say how renewal and cancelling work                                                                                                                                                         |
| **CERT-In directions 2022** (India)                                      | Security incidents                                                                          | Steps below                                                                                                                                                                                                                       |

The _other_ CIPA, the Children's Internet Protection Act, is for US schools and libraries.

## What only the owner can do

1. **Decided 2026-12-25:** the security log is kept one year (DPDP Rule 8(3); CERT-In asks for 180 days). CERT-In also wants logs kept in India, and ours are where Neon hosts the database.
2. Accept the data processing terms of Vercel, Neon, Groq, OpenRouter, Cloudflare, Cloudinary, Resend, Sentry and Polar, and keep a copy.
3. **Decided 2026-12-25:** no EU or UK representative (GDPR Article 27). Ask a lawyer which country's law the Terms should name.
4. Answer what comes to the public address: content reports within 24 hours, then 7 days; intimate pictures or harm to children at once, 48 hours at most (India's rules can ask for 2 to 3 hours); privacy requests within 30 days.
5. Before showing people's work publicly: register a DMCA agent, and read the TAKE IT DOWN Act and DSA again.
6. Before any marketing email: ask first, use an honest subject, add a postal address and an unsubscribe link that works for 30 days, and stop within 10 business days.
7. Before December 2027: renew the date in `public/.well-known/security.txt`.

## If personal data leaks

The clock starts when we notice. Write down what happened, when, whose data, and what was done.

| When            | Who                                                                                                 |
| --------------- | --------------------------------------------------------------------------------------------------- |
| Within 6 hours  | CERT-In, for the kinds of incident it lists                                                         |
| Without delay   | India's Data Protection Board (once that duty applies), with details within 72 hours                |
| Within 72 hours | The EU or UK data protection authority, unless it is unlikely to harm anyone                        |
| Without delay   | The people affected: what happened, what it can mean, what we did, what they should do, whom to ask |

First stop the leak: change the leaked key, sign everyone out by deleting sessions (ask the owner first), or roll back in Vercel.

## Known gaps

- **Pictures:** cropping or heavy editing removes the invisible pattern. The original kept in Cloudinary has only the note in the file. The mark is our own, not C2PA, so other companies' checkers don't know it; C2PA needs a certificate.
- **Text:** copied text has no mark. Nothing reliable exists for text, and hidden characters would damage people's work.
- **Picture check:** it reads the description, not an uploaded reference picture. It is an AI and will sometimes be wrong. When Groq is busy only the word list decides.
- **Age:** people can lie about their birth date, or delete the account and start again. Checking an ID costs money and would mean collecting more about everyone.
- **Never tried with the real services:** the picture check and exports of a real AI picture. Tests use stand-ins.

## Where this comes from

- DPDP: [PIB](https://pib.gov.in/PressReleasePage.aspx?PRID=2190655), [Rule 7](https://dpdprules.org/rules/7), [log retention](https://www.konfirmity.com/blog/dpdp-data-retention-and-erasure)
- CIPA: [Goodwin](https://www.goodwinlaw.com/en/insights/publications/2026/09/alerts-technology-cldr-california-curbs-cipa-pen-register-suits)
- CAN-SPAM: [FTC](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business)
- TAKE IT DOWN Act: [FTC](https://www.ftc.gov/business-guidance/resources/complying-take-it-down-act)
- EU AI Act: [Usercentrics](https://usercentrics.com/knowledge-hub/eu-ai-act-high-risk-delay-article-50-transparency-consent/)
- India IT Rules: [HLC](https://www.hlc.com/en/publications/india-introduces-mandatory-labelling-for-ai-and-3hour-takedown-for-illegal-content)
- CERT-In: [Linklaters](https://www.linklaters.com/en/insights/blogs/digilinks/2022/may/india-new-and-onerous-cyber-security-framework-and-breach-reporting-obligations)
- CalOPPA: [Termly](https://termly.io/resources/articles/caloppa/)
- EU code of practice on AI marks: [Paul Weiss](https://www.paulweiss.com/insights/client-memos/eu-finalises-transparency-rules-for-ai-generated-content)
- Asking for an age: [FTC](https://ftc.gov/tips-advice/business-center/guidance/complying-coppa-frequently-asked-questions)
- The picture check's model: [Groq](https://console.groq.com/docs/models)
