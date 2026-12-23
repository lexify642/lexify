// Contract checklists. Adapted from "indian-contracts-drafting-litigation" by
// Rushikesh R. Mahajan (MIT, © 2026), rewritten as text checks for LEXIFYI.
// See THIRD_PARTY_NOTICES.md. A check looks for wording; it does not judge quality.

const item = (label, re, why, level = "must") => ({ label, re, why, level });

const COMMON = {
  governing: item("Governing law", /govern(?:ed|ing)\s+(?:by\s+)?(?:and\s+construed\s+)?(?:.{0,60})?laws?\b|laws? of india/i, "Without it, which law applies is left to argument.", "should"),
  dispute: item("Dispute resolution", /arbitrat|dispute resolution|jurisdiction of (?:the )?courts|courts? (?:at|in|of) .{0,40}jurisdiction/i, "Say whether disputes go to arbitration or to named courts."),
  notices: item("Notices", /\bnotices?\b[^.]{0,120}(?:in writing|address|e-?mail|registered post|served|deemed)/i, "Fixes how and where a valid notice is given.", "should"),
  severability: item("Severability", /severab|(?:invalid|unenforceable)[^.]{0,160}(?:remain|not affect)/i, "Saves the rest if one clause is struck down.", "should"),
  entire: item("Entire agreement", /entire agreement|entire understanding|supersedes? all/i, "Stops earlier emails and drafts being read into the contract.", "should"),
  amendment: item("Changes only in writing", /(?:amend|modif|vari)[^.]{0,120}(?:in writing|written)/i, "Prevents claims of oral changes.", "should"),
  assignment: item("Assignment", /assign(?:ment|ed)?\b[^.]{0,140}(?:consent|transfer|third part)/i, "Says whether rights can be passed on.", "should"),
  force: item("Force majeure", /force majeure|act of god|beyond (?:the |its )?(?:reasonable )?control/i, "Covers events nobody could prevent.", "should"),
  termination: item("Term and termination", /terminat|expir/i, "Says how long it lasts and how it ends."),
};

const REG = {
  none: "Registration is not compulsory.",
  agreement: "Stamp it as an agreement under the State's stamp law before or at signing.",
};

export const TYPES = [
  {
    key: "nda", label: "Non-disclosure agreement", detect: /non[- ]disclosure|confidentiality agreement/i, stamp: REG.agreement, registration: REG.none,
    items: [
      item("Purpose of disclosure", /\bpurpose\b/i, "Use is limited to the purpose, so the purpose must be stated."),
      item("Definition of confidential information", /confidential information["”']?\s*(?:means|shall mean|includes|shall include)|definition of confidential/i, "The whole agreement depends on this definition."),
      item("Exclusions", /public(?:ly)? (?:domain|available|known)|already known|independently developed/i, "Leave out public, already known and independently developed information."),
      item("Who may see it", /need[- ]to[- ]know|employees[^.]{0,80}advis/i, "Limit it to people who need to know.", "should"),
      item("How long secrecy lasts", /(?:period of|for)\s+(?:\w+\s*)?\(?\d+\)?\s*\(?\w*\)?\s*(?:years?|months?)|perpetual|surviv/i, "A missing period invites a dispute."),
      item("Return or destruction", /return(?:ed)?\b[^.]{0,80}(?:destroy|destruct)|destroy/i, "Needed when talks end.", "should"),
      item("Injunction", /injunct|equitable relief|specific performance/i, "Money is often not enough after a leak.", "should"),
    ], common: ["dispute", "governing", "notices", "severability", "entire", "assignment"],
  },
  {
    key: "service", label: "Service agreement", detect: /service agreement|statement of work|consultancy agreement|agreement for (?:provision of )?services|master services?/i, stamp: REG.agreement, registration: REG.none,
    items: [
      item("Scope of services", /scope of (?:work|services)|statement of work|services? (?:to be )?(?:provided|rendered)/i, "Vague scope is the most common cause of fee disputes."),
      item("Fees and payment", /\bfees?\b|consideration|payment terms|invoice/i, "State the amount, due date and taxes."),
      item("GST and TDS", /\bgst\b|goods and services tax|\btds\b|tax deducted/i, "Say who bears GST and that TDS will be deducted.", "should"),
      item("Service levels or acceptance", /service levels?|\bsla\b|acceptance (?:criteria|test|procedure)|deliverables/i, "How will both sides know the work is done?", "should"),
      item("Ownership of work product", /intellectual property|work product|copyright/i, "Without a written assignment the creator usually keeps the rights."),
      item("Confidentiality", /confidential/i, "Protects what each side shares."),
      item("Indemnity", /indemnif|indemnity/i, "Who pays for third party claims.", "should"),
      item("Limit of liability", /limitation of liability|liability[^.]{0,100}(?:shall not exceed|limited to|cap)/i, "Without a cap, exposure is open ended.", "should"),
    ], common: ["termination", "dispute", "governing", "force", "notices", "assignment", "amendment", "severability", "entire"],
  },
  {
    key: "employment", label: "Employment or contractor agreement", detect: /employment agreement|contract of employment|appointment letter|independent contractor|\bemployee\b/i, stamp: REG.agreement, registration: REG.none,
    items: [
      item("Role and duties", /designation|duties|responsibilit|position of/i, "State the post and what it involves."),
      item("Pay", /salary|remuneration|compensation|\bctc\b|wages/i, "State the amount and its parts."),
      item("Provident fund, ESI and gratuity", /provident fund|\bepf\b|\besic?\b|gratuity/i, "Statutory benefits cannot be contracted out of.", "should"),
      item("Probation", /probation/i, "Say how long and how it is confirmed.", "should"),
      item("Working hours and leave", /working hours|hours of work|\bleave\b/i, "Must not fall below the applicable labour law.", "should"),
      item("Notice period", /notice period|(?:days|months?)['’]?\s*(?:prior )?(?:written )?notice/i, "Applies to both sides."),
      item("Confidentiality", /confidential/i, "Covers employer information during and after service."),
      item("Ownership of inventions and work", /intellectual property|inventions?|work product/i, "Needs an express assignment.", "should"),
    ], common: ["termination", "dispute", "governing", "notices", "severability", "entire"],
  },
  {
    key: "lease", label: "Lease or leave and licence", detect: /lease deed|leave and licen[cs]e|rent(?:al)? agreement|\blessor\b|\blicensor\b/i,
    stamp: "Stamp duty depends on the State, the term, the rent and the deposit.", registration: "A lease from year to year, for more than one year, or reserving a yearly rent must be registered (Registration Act, section 17(1)(d)). In Maharashtra every leave and licence agreement must be in writing and registered (Maharashtra Rent Control Act, section 55).",
    items: [
      item("Description of the premises", /schedule|premises (?:situated|located|bearing|being)|admeasuring|sq\.? ?(?:ft|feet|m)/i, "Give the address, area and boundaries."),
      item("Rent or licence fee", /\brent\b|licen[cs]e fee|compensation/i, "State the amount and the due date."),
      item("Security deposit and refund", /security deposit|refundable deposit/i, "Say when it is refunded and what may be deducted."),
      item("Term", /(?:period|term) of\s+[\w() -]{0,30}(?:months?|years?)|commenc/i, "State the start and end dates."),
      item("Permitted use", /residential|commercial (?:use|purpose)|purpose of/i, "Limit how the premises may be used.", "should"),
      item("No subletting", /sub-?let|sub-?licen[cs]e|part with possession/i, "Stops the occupier bringing in others.", "should"),
      item("Repairs and outgoings", /repair|maintenance|electricity|outgoings|property tax/i, "Say who pays for what.", "should"),
      item("Handing back possession", /vacate|vacant (?:and peaceful )?possession|hand ?over/i, "Include the consequence of staying on."),
    ], common: ["termination", "dispute", "notices"],
  },
  {
    key: "sale", label: "Sale deed", detect: /sale deed|deed of sale|absolute sale|\bvendee\b/i,
    stamp: "Stamp duty is on the market value or the price, whichever is higher, at the State's rate.", registration: "Registration is compulsory (Transfer of Property Act, section 54; Registration Act, section 17(1)(b)). Without it title does not pass.",
    items: [
      item("How the seller got title", /whereas[\s\S]{0,1500}(?:owner|purchased|inherit|acquired|partition|allotted)/i, "Recite the chain of title."),
      item("Price and receipt", /consideration|sale price/i, "State the price, how it was paid, and that it was received."),
      item("Words of transfer", /(?:sell|convey|transfer|assign)s?\b[^.]{0,200}(?:right|title|interest|absolute)/i, "The deed must itself transfer the title."),
      item("Property schedule with boundaries", /schedule[\s\S]{0,2500}(?:north|east|boundar|bounded)/i, "Give survey or plot number, area and four boundaries."),
      item("Possession", /possession/i, "Say it has been handed over."),
      item("Free from encumbrances", /encumbranc|free from (?:all )?(?:charge|mortgage|claims)/i, "The seller's promise that nothing is outstanding."),
      item("Seller's indemnity for title", /indemnif|make good/i, "Cover for a defect in title.", "should"),
      item("Tax deducted on the price", /\btds\b|tax deducted|deducted? (?:tax )?at source/i, "The buyer generally deducts tax when the price or value is ₹50 lakh or more. Confirm the current provision.", "should"),
      item("Witnesses", /witness/i, "Two attesting witnesses are the normal practice.", "should"),
    ], common: [],
  },
  {
    key: "poa", label: "Power of attorney", detect: /power of attorney|\battorney\b/i, stamp: "Duty depends on the State and is much higher when the power covers sale of property.", registration: "Registration is often needed when the power covers immovable property. Check the State rule. A power used to present a document for registration must be authenticated under section 33 of the Registration Act.",
    items: [
      item("Who gives it and who receives it", /principal|executant|do hereby (?:appoint|nominate|constitute)|appoint/i, "Give full names, addresses and identity details."),
      item("List of powers", /to (?:sign|represent|appear|execute|manage|operate|file|present)/i, "Powers are read strictly, so list each one."),
      item("Duration or revocation", /revo[ck]|valid (?:for|until|till)|irrevocable/i, "Say when it ends."),
      item("Delegation", /sub-?delegat|substitut|delegate/i, "An agent normally cannot pass on the power (Contract Act, section 190).", "should"),
      item("Ratification of acts", /ratif/i, "Confirms that acts within the power bind the principal.", "should"),
      item("Notary or witnesses", /notar|witness|sub-registrar/i, "Many offices refuse a power without attestation.", "should"),
    ], common: [],
  },
  {
    key: "sha", label: "Shareholders agreement", detect: /shareholders['’]? agreement|reserved matters|tag[- ]along|drag[- ]along/i, stamp: REG.agreement, registration: REG.none,
    items: [
      item("Shareholding", /share(?:holding)? (?:pattern|capital)|equity shares/i, "Attach the capital table."),
      item("Board and quorum", /board of directors|nominee director|quorum/i, "Who appoints directors and what makes a valid meeting."),
      item("Reserved matters", /reserved matters?|affirmative (?:vote|consent)/i, "Decisions that need the investor's consent."),
      item("Transfer restrictions", /right of first (?:refusal|offer)|pre-?emption|\brofr\b|lock-?in/i, "Controls who can become a shareholder."),
      item("Tag along and drag along", /tag[- ]along|drag[- ]along/i, "Protects both sides on a sale.", "should"),
      item("Exit", /\bexit\b|\bipo\b|buy-?back|initial public/i, "How and when investors can leave.", "should"),
      item("Information rights", /information rights?|financial statements|inspect/i, "What reports shareholders receive.", "should"),
      item("Deadlock", /deadlock/i, "What happens when the board is split.", "should"),
      item("Matching changes to the articles", /articles of association|\baoa\b/i, "Transfer limits should also be in the company's articles, or they may not bind the company."),
    ], common: ["dispute", "governing", "notices", "amendment", "severability", "entire"],
  },
  {
    key: "will", label: "Will", detect: /last will|testament|\btestator|bequeath/i, stamp: "A will needs no stamp duty.", registration: "Registration is optional (Registration Act, section 18). It helps prove the will.",
    items: [
      item("Sound mind and free will", /sound (?:and disposing )?mind|free will|without (?:any )?(?:coercion|undue)/i, "The first thing a challenger attacks."),
      item("Earlier wills revoked", /revoke[\s\S]{0,120}(?:will|codicil|testament)/i, "Avoids two wills competing."),
      item("Executor", /executor/i, "Name one, and a substitute.", "should"),
      item("Gifts clearly described", /bequeath|devise|give (?:and|my)/i, "Identify each asset and each beneficiary."),
      item("Everything else (residue)", /residu|remaining (?:property|estate|assets)|rest of my/i, "Without it, assets left out pass as if there were no will.", "should"),
      item("Two witnesses", /witness(?:es)?[\s\S]{0,400}(?:2\.|\(2\)|second|two|both)|two witnesses/i, "Two or more witnesses must attest (Indian Succession Act, section 63). A Muslim will follows personal law instead."),
    ], common: [],
  },
  {
    key: "loan", label: "Loan agreement", detect: /loan agreement|facility agreement|\bborrower\b/i, stamp: REG.agreement, registration: "The loan agreement need not be registered. A mortgage deed usually must be.",
    items: [
      item("Loan amount and payout", /loan (?:amount|of)|principal (?:amount|sum)|disburs/i, "State the sum and how it is paid."),
      item("Interest", /\binterest\b[^.]{0,80}(?:%|per ?cent|rate|per annum)|interest[- ]free/i, "State the rate, or that there is none."),
      item("Repayment schedule", /repay|instal|\bemi\b/i, "Dates and amounts."),
      item("Default", /event of default|\bdefault\b/i, "What counts as default."),
      item("Recall of the full loan", /accelerat|entire (?:loan|outstanding|amount)[^.]{0,80}(?:due|payable)|recall/i, "Lets the lender claim everything after default.", "should"),
      item("Security or guarantee", /secur(?:ity|ed by)|guarant|hypothecat|mortgage|pledge|unsecured/i, "Say what backs the loan, or that it is unsecured.", "should"),
      item("Cheques", /cheque|negotiable instruments|section 138/i, "Record cheques given and why.", "should"),
    ], common: ["dispute", "governing", "notices", "severability", "entire"],
  },
  {
    key: "arbitration", label: "Arbitration agreement or clause", detect: /arbitration agreement|submission to arbitration/i, stamp: REG.agreement, registration: REG.none,
    items: [
      item("Wide scope", /arising (?:out of|from)|in connection with|in relation to/i, "Cover disputes “arising out of or in connection with” the contract."),
      item("Mandatory wording", /shall be (?:referred|finally|settled|resolved|submitted|decided)/i, "“May” is not a binding agreement to arbitrate."),
      item("Interim relief", /interim (?:relief|measure)|section 9/i, "Keeps the court open for urgent orders.", "should"),
      item("Language", /language/i, "Avoids translation disputes.", "should"),
      item("Confidentiality", /confidential/i, "Section 42A already covers much of this.", "should"),
    ], common: ["governing"],
  },
];

export const COMMON_ITEMS = COMMON;
