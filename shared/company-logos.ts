export const PRODUCT_COMPANIES = [
  "Google",
  "Microsoft",
  "Amazon",
  "Apple",
  "Meta",
  "Netflix",
  "Adobe",
  "Salesforce",
  "Uber",
  "Atlassian",
  "NVIDIA",
  "Stripe"
] as const;

export const SERVICE_COMPANIES = [
  "TCS",
  "Infosys",
  "Wipro",
  "Accenture",
  "Cognizant",
  "Capgemini",
  "IBM",
  "Deloitte",
  "HCLTech",
  "Tech Mahindra"
] as const;

export type CompanyLogoKey =
  | "google"
  | "microsoft"
  | "amazon"
  | "apple"
  | "meta"
  | "netflix"
  | "adobe"
  | "salesforce"
  | "uber"
  | "atlassian"
  | "nvidia"
  | "stripe"
  | "tcs"
  | "infosys"
  | "wipro"
  | "accenture"
  | "cognizant"
  | "capgemini"
  | "ibm"
  | "deloitte"
  | "hcltech"
  | "tech-mahindra"
  | "perplexity"
  | "kpmg"
  | "ey";

export interface CompanyLogoMeta {
  key: CompanyLogoKey;
  surface: "light" | "dark" | "indigo";
  aspect: "square" | "wide";
}

const NORMALIZED_LOGO_MAP: Record<string, CompanyLogoKey> = {
  google: "google",
  microsoft: "microsoft",
  amazon: "amazon",
  apple: "apple",
  meta: "meta",
  netflix: "netflix",
  adobe: "adobe",
  salesforce: "salesforce",
  uber: "uber",
  atlassian: "atlassian",
  nvidia: "nvidia",
  stripe: "stripe",
  tcs: "tcs",
  infosys: "infosys",
  wipro: "wipro",
  accenture: "accenture",
  cognizant: "cognizant",
  capgemini: "capgemini",
  ibm: "ibm",
  deloitte: "deloitte",
  hcltech: "hcltech",
  techmahindra: "tech-mahindra",
  perplexity: "perplexity",
  kpmg: "kpmg",
  ey: "ey"
};

export const COMPANY_LOGO_META: Record<CompanyLogoKey, CompanyLogoMeta> = {
  google: { key: "google", surface: "light", aspect: "square" },
  microsoft: { key: "microsoft", surface: "light", aspect: "square" },
  amazon: { key: "amazon", surface: "light", aspect: "square" },
  apple: { key: "apple", surface: "light", aspect: "square" },
  meta: { key: "meta", surface: "light", aspect: "square" },
  netflix: { key: "netflix", surface: "dark", aspect: "square" },
  adobe: { key: "adobe", surface: "light", aspect: "square" },
  salesforce: { key: "salesforce", surface: "light", aspect: "square" },
  uber: { key: "uber", surface: "dark", aspect: "square" },
  atlassian: { key: "atlassian", surface: "light", aspect: "square" },
  nvidia: { key: "nvidia", surface: "light", aspect: "square" },
  stripe: { key: "stripe", surface: "indigo", aspect: "square" },
  tcs: { key: "tcs", surface: "light", aspect: "wide" },
  infosys: { key: "infosys", surface: "light", aspect: "wide" },
  wipro: { key: "wipro", surface: "light", aspect: "square" },
  accenture: { key: "accenture", surface: "light", aspect: "square" },
  cognizant: { key: "cognizant", surface: "light", aspect: "square" },
  capgemini: { key: "capgemini", surface: "light", aspect: "square" },
  ibm: { key: "ibm", surface: "light", aspect: "wide" },
  deloitte: { key: "deloitte", surface: "dark", aspect: "square" },
  hcltech: { key: "hcltech", surface: "light", aspect: "wide" },
  "tech-mahindra": { key: "tech-mahindra", surface: "light", aspect: "wide" },
  perplexity: { key: "perplexity", surface: "light", aspect: "square" },
  kpmg: { key: "kpmg", surface: "light", aspect: "wide" },
  ey: { key: "ey", surface: "light", aspect: "square" }
};

export function resolveCompanyLogoKey(company: string): CompanyLogoKey | null {
  const normalized = company.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!normalized) return null;
  return NORMALIZED_LOGO_MAP[normalized] ?? null;
}

export function getCompanyLogoMeta(company: string): CompanyLogoMeta | null {
  const key = resolveCompanyLogoKey(company);
  return key ? COMPANY_LOGO_META[key] : null;
}
