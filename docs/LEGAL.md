# Laws this app has to follow

Checked 2026-12-25 against public summaries, not by a lawyer. Have one read this and the Privacy and Terms pages before selling plans. The app is run by one person from India and open to anyone.

## What applies, and what the app does

| Law                                                                      | Why it matters here                                                                         | In the app                                                                                                                |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **GDPR / UK GDPR**                                                       | People in Europe can sign up                                                                | Reasons per kind of data, rights, export, deletion and complaints on `/privacy`                                           |
| **India DPDP Act 2023, Rules 2025** (main duties from about 13 May 2027) | Run from India                                                                              | Itemised notice, named contact, answer within 30 days (the law allows 90), 18+ in India                                   |
| **EU cookie rules (ePrivacy)**                                           | Same                                                                                        | Off until accepted, yes and no look the same, "Cookie choices" in the footer and Settings                                 |
| **CIPA** (California Invasion of Privacy Act)                            | AI companies process chats                                                                  | Said beside every prompt box and on `/privacy#ai`; no session recording, analytics or click trail                         |
| **CalOPPA, CCPA** (California)                                           | CalOPPA has no size limit; CCPA starts at a size we are far from                            | Policy date, Do Not Track, no selling, rights                                                                             |
| **COPPA and other child rules**                                          | Under 13 needs a parent's consent                                                           | 16+ (18+ in India), said before an account is made                                                                        |
| **CAN-SPAM** (and Canada's CASL)                                         | We send email                                                                               | Account emails only, honest sender and subject, each says why it came                                                     |
| **EU AI Act, Article 50** (since 2 August 2026)                          | We make AI text and pictures                                                                | AI is named as AI; every exported picture carries a machine-readable mark (`src/lib/ai-mark.ts`)                          |
| **India IT Rules** (AI labels since 20 February 2026)                    | Same                                                                                        | The mark, a visible "AI-generated" label that is on by default, refusal of sexual pictures, a named person for complaints |
| **DMCA, TAKE IT DOWN Act, EU DSA**                                       | Aimed at sites that show people's content to others. Work here is private, so mostly not us | A way to report, with times, in the Terms                                                                                 |
| **ADA, European Accessibility Act**                                      | Public website                                                                              | WCAG 2.2 AA checks in CI                                                                                                  |
| **Consumer and auto-renewal laws, card rules (PCI DSS)**                 | Only once plans are sold                                                                    | Polar sells and takes the card; Terms say how renewal and cancelling work                                                 |
| **CERT-In directions 2022** (India)                                      | Security incidents                                                                          | Steps below                                                                                                               |

The _other_ CIPA, the Children's Internet Protection Act, is for US schools and libraries.

## What only the owner can do

1. **Security log: 90 days or longer?** CERT-In asks for 180 days of logs, kept in India, and DPDP Rule 8(3) is widely read as asking for one year from May 2027. We delete after 90 days (owner decision, 2026-12-23).
2. Accept the data processing terms of Vercel, Neon, Groq, OpenRouter, Cloudflare, Cloudinary, Resend, Sentry and Polar, and keep a copy.
3. Ask a lawyer whether an EU and a UK representative is needed (GDPR Article 27), and which country's law the Terms should name.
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

- The mark in a picture is lost when a site saves the picture again, and AI **text** carries no mark. The EU's rules ask for marks that last where that is technically possible. No free tool was found that does it in the browser.
- The picture check knows English words only, and can't tell whether a picture shows a real person.
- Age is stated by the person, not checked.

## Where this comes from

- DPDP: [PIB](https://pib.gov.in/PressReleasePage.aspx?PRID=2190655), [Rule 7](https://dpdprules.org/rules/7), [log retention](https://www.konfirmity.com/blog/dpdp-data-retention-and-erasure)
- CIPA: [Goodwin](https://www.goodwinlaw.com/en/insights/publications/2026/09/alerts-technology-cldr-california-curbs-cipa-pen-register-suits)
- CAN-SPAM: [FTC](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business)
- TAKE IT DOWN Act: [FTC](https://www.ftc.gov/business-guidance/resources/complying-take-it-down-act)
- EU AI Act: [Usercentrics](https://usercentrics.com/knowledge-hub/eu-ai-act-high-risk-delay-article-50-transparency-consent/)
- India IT Rules: [HLC](https://www.hlc.com/en/publications/india-introduces-mandatory-labelling-for-ai-and-3hour-takedown-for-illegal-content)
- CERT-In: [Linklaters](https://www.linklaters.com/en/insights/blogs/digilinks/2022/may/india-new-and-onerous-cyber-security-framework-and-breach-reporting-obligations)
- CalOPPA: [Termly](https://termly.io/resources/articles/caloppa/)
