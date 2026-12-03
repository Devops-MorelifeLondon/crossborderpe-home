// scripts/audit-and-update-bank-pages.js
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const cbpPath = path.join(rootDir, "lib", "cbp-1.json");

const AUDIENCE_KEYS = [
  "targetAudience", "target_audience", "target_audience_fit",
  "who_this_service_is_for_and_who_it_is_not_for", "whoThisServiceIsForAndWhoItIsNotFor",
  "who_this_service_is_for_and_not_for", "whoThisServiceIsForAndNotFor",
  "who_this_is_for_and_who_it_is_not_for", "who_this_is_for_and_not_for",
  "who_this_is_for", "whoThisIsFor", "who_this_service_is_for",
  "whoThisServiceIsFor", "who_service_is_for", "audience_fit", "audienceFit",
  "audienceQualification", "service_suitability", "service_fit", "service_scope",
  "suitability", "eligibility_criteria", "eligibility_fit",
];

const NOT_FOR_KEYS = [
  "whoIsNotFor", "not_for_you", "who_it_is_not_for", "not_ideal_for", "not_for",
  "not_for_section", "not_for_list", "who_this_is_not_for", "non_ideal_clients",
  "nonIdealClients", "not_suitable_for", "unsuitable_clients",
  "non_ideal_candidates", "not_fit_for", "whoThisIsNotFor", "notSuitable",
  "non_eligible_clients", "whoItIsNotFor", "not_for_whom", "notForWhom",
  "who_this_service_is_not_for", "exclusions", "non_target_audience",
  "non_target_clients", "whoThisServiceIsNotFor", "ineligibleProfiles",
  "notTargetAudience", "notFor", "unsuitable_for", "isNotFor", "not_ideal_clients",
];

const DISCLAIMER_KEYS = ["legalDisclaimer", "legal_disclaimer"];

const REQUIRED_EXCLUSIONS = [
  {
    key: "unregulated_fin",
    pattern: /unregulated\s+(financial|crypto|fx|payment|money|remittance|intermediat)/i,
    label: "Unregulated financial intermediation, unlicensed money transmission, or unauthorized FX/crypto brokerage",
  },
  {
    key: "anonymous_shell",
    pattern: /anonymous\s+shell|shell\s+(compan|entit|operat)/i,
    label: "Anonymous shell operations or entities lacking verifiable ultimate beneficial ownership (UBO) and commercial substance",
  },
  {
    key: "adult_ent",
    pattern: /adult\s+entertainment/i,
    label: "Adult entertainment and explicit content businesses",
  },
  {
    key: "unlicensed_gambling",
    pattern: /(unlicensed|unregistered|illegal)\s+gambling/i,
    label: "Unlicensed gambling, betting, or unauthorized gaming operations",
  },
  {
    key: "sanctioned",
    pattern: /sanctioned\s+(territor|countr|jurisdiction|entit|person|region)/i,
    label: "Entities or individuals operating in, or connected to, sanctioned territories (OFAC, UN, EU, or UK sanctions lists)",
  },
];

function applySafeReplacements(text) {
  let updated = text;

  // 1. Yield-bearing / interest-bearing -> non-interest operating / non-interest current
  updated = updated.replace(/\byield-bearing\b/gi, "non-interest operating");
  updated = updated.replace(/\binterest-bearing\b/gi, "non-interest current");

  // 2. Treasury replacements (preserve "Amnis Treasury")
  const placeholder = "__AMNIS_TREASURY_PRESERVE__";
  updated = updated.replace(/Amnis Treasury/g, placeholder);

  const treasuryRules = [
    [/\btreasury vehicles\b/gi, "multi-currency settlement accounts"],
    [/\btreasury vehicle\b/gi, "multi-currency settlement account"],
    [/\bmulti-currency treasury accounts\b/gi, "multi-currency settlement accounts"],
    [/\bmulti-currency treasury account\b/gi, "multi-currency settlement account"],
    [/\btreasury accounts\b/gi, "multi-currency settlement accounts"],
    [/\btreasury account\b/gi, "multi-currency settlement account"],
    [/\btreasury management\b/gi, "operating account management"],
    [/\btreasury services\b/gi, "operating account services"],
    [/\btreasury operations\b/gi, "settlement operations"],
    [/\btreasury facilities\b/gi, "multi-currency settlement facilities"],
    [/\btreasury functionality\b/gi, "multi-currency settlement functionality"],
    [/\btreasury infrastructure\b/gi, "operating account infrastructure"],
    [/\btreasury tools\b/gi, "operating account tools"],
    [/\btreasury desks\b/gi, "multi-currency settlement desks"],
    [/\btreasury lines\b/gi, "multi-currency settlement lines"],
    [/\btreasury reserves\b/gi, "operating reserves"],
    [/\btreasury deposits\b/gi, "operating account deposits"],
    [/\btreasury solutions\b/gi, "operating account solutions"],
    [/\btreasury capabilities\b/gi, "multi-currency settlement capabilities"],
    [/\btreasury requirements\b/gi, "operating account requirements"],
    [/\btreasury and holding hub\b/gi, "operating account and holding hub"],
    [/\btreasury and global settlement\b/gi, "operating account and global settlement"],
    [/\btreasury capital transfer\b/gi, "operating capital transfer"],
    [/\bmulti-currency treasury\b/gi, "multi-currency operating accounts"],
    [/\bcorporate treasury\b/gi, "corporate operating accounts"],
    [/\binstitutional treasury\b/gi, "institutional operating accounts"],
    [/\benterprise treasury\b/gi, "enterprise operating accounts"],
    [/\boffshore treasury\b/gi, "offshore operating accounts"],
    [/\bcommercial treasury\b/gi, "commercial operating accounts"],
    [/\btreasury\b/gi, "operating account"],
  ];

  for (const [re, rep] of treasuryRules) {
    updated = updated.replace(re, rep);
  }

  updated = updated.replace(new RegExp(placeholder, "g"), "Amnis Treasury");
  return updated;
}

function rewriteInterestAndCredit(text, keyPath) {
  // Do not rewrite legal disclaimers or "who is not for" exclusions
  if (
    /legalDisclaimer|legal_disclaimer|notFor|not_for|whoIsNotFor|who_this_is_not_for|not_ideal|unsuitable|notTarget/i.test(
      keyPath
    )
  ) {
    return text;
  }

  let updated = text;

  // Specific interest/credit/lending phrases in body copy, tables, and FAQs
  const rules = [
    [
      /Focus on transactional execution and safeguarding rather than balance sheet lending/gi,
      "Focus on non-interest transactional execution, multi-currency settlements, and safeguarding",
    ],
    [
      /Comprehensive corporate credit, operating account, and trade finance lines/gi,
      "Multi-currency operating accounts, domestic clearing, and payment rails",
    ],
    [
      /Comprehensive corporate credit, treasury, and trade finance lines/gi,
      "Multi-currency operating accounts, domestic clearing, and payment rails",
    ],
    [
      /corporate credit facilities/gi,
      "multi-currency settlement facilities",
    ],
    [
      /corporate credit cards with revolving credit limits are typically restricted to traditional banks and require an established financial track record\./gi,
      "All card programs focus strictly on pre-funded corporate debit cards linked directly to your non-interest operating balance, with no revolving credit limits.",
    ],
    [
      /Corporate credit cards, however, usually require domestic US credit history or a dedicated cash collateral deposit\./gi,
      "All card programs focus strictly on pre-funded corporate debit cards linked directly to your non-interest operating balance, with no credit lines or debt facilities.",
    ],
    [
      /Unsecured corporate credit cards from traditional Canadian banks usually require a Canadian credit history or a personal guarantee from a resident director\. Non-resident founders typically utilize secured cards or pre-funded corporate debit cards\./gi,
      "Non-resident founders utilize virtual and physical corporate debit cards linked directly to their pre-funded, non-interest operating account balance for team expenses and international settlements.",
    ],
    [
      /Corporate credit cards involve a separate underwriting process and often require consecutive months of domestic operating history\./gi,
      "Corporate debit cards are linked directly to your non-interest current account balance for straightforward operational expense management.",
    ],
    [
      /Corporate credit cards typically require a cash collateral deposit or local credit underwriting\./gi,
      "Corporate debit cards are linked directly to your non-interest operating account balance for straightforward operational expense management.",
    ],
    [
      /Many international banks in Belize issue corporate credit or prepaid cards denominated in USD\. Card availability, international shipping, and collateral deposit requirements vary by institution and must be confirmed during onboarding\./gi,
      "Many international banks in Belize issue corporate debit or prepaid cards denominated in USD linked directly to your non-interest operating balance. Card availability and international shipping vary by institution and must be confirmed during onboarding.",
    ],
    [
      /While it is not a full credit institution offering credit cards or large enterprise debt, it provides Finnish IBANs, payment clearing, and bookkeeping tools for Finnish companies\./gi,
      "It provides Finnish IBANs, non-interest operating accounts, payment clearing, and bookkeeping tools for Finnish companies.",
    ],
    [
      /primarily focused on payments and currency exchange without lending facilities\./gi,
      "strictly focused on non-interest current accounts, multi-currency settlements, and payment rails.",
    ],
    [
      /robust operating account services, lines of credit, and institutional multi-currency capabilities/gi,
      "robust operating account services and institutional multi-currency settlement capabilities",
    ],
    [
      /robust treasury services, lines of credit, and institutional multi-currency capabilities/gi,
      "robust operating account services and institutional multi-currency settlement capabilities",
    ],
    [
      /large operating account deposits, letter of credit facilities, physical branch interactions, or specialized lending\./gi,
      "large operating account deposits, physical branch interactions, or domestic clearing rails.",
    ],
    [
      /though their scope of local lending, deposit insurance, and complex trade financing is more limited compared to universal banks\./gi,
      "focusing strictly on non-interest multi-currency settlement accounts and international payment rails.",
    ],
    [
      /sophisticated cross-border operating account management, and corporate lending for structured operations\./gi,
      "sophisticated cross-border operating account management, and multi-currency settlement rails for structured operations.",
    ],
    [
      /offering corporate lending, multi-currency international wire operations, and comprehensive supplier payment portals\./gi,
      "offering non-interest corporate current accounts, multi-currency international wire operations, and comprehensive supplier payment portals.",
    ],
    [
      /Leading corporate lending bank with deep commercial footprint/gi,
      "Leading commercial bank offering non-interest corporate current accounts and payment rails with a deep footprint",
    ],
    // Corporate debit/credit card questions & answers (preserving merchant acquiring)
    [/\bdebit and credit cards\b/gi, "corporate debit cards"],
    [/\bdebit or credit cards\b/gi, "corporate debit cards"],
    [/\bdebit or credit card\b/gi, "corporate debit card"],
    [/\bcredit or debit card\b/gi, "corporate debit card"],
    [/\bdebit\/credit cards\b/gi, "corporate debit cards"],
    [/\bcorporate credit card\b/gi, "corporate debit card"],
    [/\bcorporate credit cards\b/gi, "corporate debit cards"],
    [
      /subject to credit checks, deposit requirements, and corporate resolution authorizations\./gi,
      "linked directly to your non-interest operating balance and subject to corporate resolution authorizations.",
    ],
  ];

  for (const [re, rep] of rules) {
    updated = updated.replace(re, rep);
  }

  return updated;
}

function standardizeDisclaimer(D, countryName, changes) {
  const INTERMEDIARY_RE = /intermediary|introduction partner|introducer/i;
  const NO_GUARANTEE_RE = /not guarantee|no guarantee|cannot guarantee|never guarantee|do not guarantee/i;

  const standardClause =
    "We act strictly as an independent corporate services intermediary and introduction partner—not a licensed bank, deposit-taking institution, or lender—and we do not guarantee account approval, as all onboarding decisions rest solely with the respective financial institutions.";

  let foundKey = DISCLAIMER_KEYS.find((k) => D[k] !== undefined);
  if (!foundKey) {
    D.legalDisclaimer = standardClause;
    changes.push("Added standardized intermediary & no-guarantee legalDisclaimer");
    return;
  }

  const val = D[foundKey];
  if (typeof val === "string") {
    const hasIntermediary = INTERMEDIARY_RE.test(val);
    const hasNoGuarantee = NO_GUARANTEE_RE.test(val);
    if (!hasIntermediary || !hasNoGuarantee) {
      const additions = [];
      if (!hasIntermediary) {
        additions.push(
          "We act strictly as a corporate services intermediary and introduction partner, not a licensed bank or deposit-taking institution."
        );
      }
      if (!hasNoGuarantee) {
        additions.push(
          "We do not guarantee account approval; all onboarding and risk underwriting decisions remain at the sole discretion of the respective financial institutions."
        );
      }
      D[foundKey] = (val.trim().replace(/\.$/, "") + ". " + additions.join(" ")).trim();
      changes.push(`Updated ${foundKey} (${!hasIntermediary ? "added intermediary role" : ""}${!hasIntermediary && !hasNoGuarantee ? ", " : ""}${!hasNoGuarantee ? "added no-guarantee clause" : ""})`);
    }
  } else if (val && typeof val === "object") {
    const textKey = ["text", "disclaimer_text", "content"].find((tk) => typeof val[tk] === "string");
    if (textKey) {
      const cur = val[textKey];
      const hasIntermediary = INTERMEDIARY_RE.test(cur);
      const hasNoGuarantee = NO_GUARANTEE_RE.test(cur);
      if (!hasIntermediary || !hasNoGuarantee) {
        const additions = [];
        if (!hasIntermediary) {
          additions.push(
            "We act strictly as a corporate services intermediary and introduction partner, not a licensed bank or deposit-taking institution."
          );
        }
        if (!hasNoGuarantee) {
          additions.push(
            "We do not guarantee account approval; all onboarding and risk underwriting decisions remain at the sole discretion of the respective financial institutions."
          );
        }
        val[textKey] = (cur.trim().replace(/\.$/, "") + ". " + additions.join(" ")).trim();
        changes.push(`Updated ${foundKey}.${textKey} (${!hasIntermediary ? "added intermediary role" : ""}${!hasIntermediary && !hasNoGuarantee ? ", " : ""}${!hasNoGuarantee ? "added no-guarantee clause" : ""})`);
      }
    } else {
      val.text = standardClause;
      changes.push(`Added ${foundKey}.text with standardized intermediary & no-guarantee disclaimer`);
    }
  }
}

function standardizeExclusions(D, changes) {
  let audKey = AUDIENCE_KEYS.find((k) => D[k] && typeof D[k] === "object");
  if (!audKey) {
    D.targetAudience = {
      title: "Who This Service Is For & Who It Is Not For",
      whoIsNotFor: {
        points: REQUIRED_EXCLUSIONS.map((e) => e.label),
      },
    };
    changes.push("Created targetAudience.whoIsNotFor with all 5 required compliance exclusions");
    return;
  }

  const aud = D[audKey];
  let notForKey = NOT_FOR_KEYS.find((k) => aud[k] !== undefined);
  if (!notForKey) {
    aud.whoIsNotFor = { points: REQUIRED_EXCLUSIONS.map((e) => e.label) };
    changes.push(`Added ${audKey}.whoIsNotFor with all 5 required compliance exclusions`);
    return;
  }

  let targetArray = null;
  const nf = aud[notForKey];
  if (Array.isArray(nf)) {
    targetArray = nf;
  } else if (nf && typeof nf === "object") {
    const arrKey = ["points", "criteria", "items", "list", "profiles", "bullet_points"].find((k) =>
      Array.isArray(nf[k])
    );
    if (arrKey) {
      targetArray = nf[arrKey];
    } else {
      const single = nf.content || nf.description || nf.text || "";
      nf.points = single ? [single] : [];
      targetArray = nf.points;
    }
  } else if (typeof nf === "string") {
    aud[notForKey] = [nf];
    targetArray = aud[notForKey];
  }

  if (!targetArray) return;

  const combinedText = targetArray
    .map((item) => {
      if (typeof item === "string") return item;
      if (item && typeof item === "object") {
        if (item.title && item.description) return `${item.title}: ${item.description}`;
        return item.title || item.point || item.description || item.text || "";
      }
      return "";
    })
    .join(" ");

  const added = [];
  for (const req of REQUIRED_EXCLUSIONS) {
    if (!req.pattern.test(combinedText)) {
      targetArray.push(req.label);
      added.push(req.key);
    }
  }
  if (added.length > 0) {
    changes.push(`Added missing exclusions to ${audKey}.${notForKey}: ${added.join(", ")}`);
  }
}

function walkAndTransform(obj, keyPath, textChanges) {
  if (typeof obj === "string") {
    let next = applySafeReplacements(obj);
    next = rewriteInterestAndCredit(next, keyPath);
    if (next !== obj) {
      textChanges.push({ path: keyPath, before: obj, after: next });
    }
    return next;
  }
  if (Array.isArray(obj)) {
    return obj.map((item, i) => walkAndTransform(item, `${keyPath}[${i}]`, textChanges));
  }
  if (obj && typeof obj === "object") {
    for (const key of Object.keys(obj)) {
      const nextPath = keyPath ? `${keyPath}.${key}` : key;
      obj[key] = walkAndTransform(obj[key], nextPath, textChanges);
    }
    return obj;
  }
  return obj;
}

function main() {
  const raw = fs.readFileSync(cbpPath, "utf8");
  const entries = JSON.parse(raw);

  const summary = {
    totalCountries: entries.length,
    countriesModified: 0,
    totalTextRewrites: 0,
    totalComplianceUpdates: 0,
    details: [],
  };

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const D = entry.Data || entry;
    const country = entry.country || D.country || `Entry ${i}`;
    const textChanges = [];
    const complianceChanges = [];

    // Step 1 & 2: Safe replacements + interest/credit rewrites
    if (entry.Data) {
      entry.Data = walkAndTransform(entry.Data, "Data", textChanges);
    } else {
      entries[i] = walkAndTransform(entry, `Entry[${i}]`, textChanges);
    }

    // Step 3: Intermediary disclaimer & "Who This Service Is Not For" exclusions
    standardizeDisclaimer(D, country, complianceChanges);
    standardizeExclusions(D, complianceChanges);

    if (textChanges.length > 0 || complianceChanges.length > 0) {
      summary.countriesModified++;
      summary.totalTextRewrites += textChanges.length;
      summary.totalComplianceUpdates += complianceChanges.length;
      summary.details.push({
        country,
        textChangesCount: textChanges.length,
        complianceChanges,
        sampleTextChanges: textChanges.slice(0, 3),
      });
    }
  }

  fs.writeFileSync(cbpPath, JSON.stringify(entries, null, 2) + "\n", "utf8");

  console.log("=== Compliance Audit & Update Summary ===");
  console.log(`Target file: lib/cbp-1.json (powers all ${entries.length} business bank account pages)`);
  console.log(`Countries modified: ${summary.countriesModified} / ${summary.totalCountries}`);
  console.log(`Total text rewrites (treasury / interest / credit): ${summary.totalTextRewrites}`);
  console.log(`Total compliance standardizations (disclaimer / exclusions): ${summary.totalComplianceUpdates}`);
  console.log("\nPer-country breakdown (first 15 shown, full report written to scratch if needed):");
  summary.details.slice(0, 15).forEach((d) => {
    console.log(`- ${d.country}: ${d.textChangesCount} text rewrites, ${d.complianceChanges.length} compliance updates`);
    d.complianceChanges.forEach((c) => console.log(`    * ${c}`));
  });
}

main();
