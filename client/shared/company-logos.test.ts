import test from "node:test";
import assert from "node:assert/strict";
import {
  COMPANY_LOGO_META,
  getCompanyLogoMeta,
  PRODUCT_COMPANIES,
  resolveCompanyLogoKey,
  SERVICE_COMPANIES
} from "./company-logos";
import { PLACEMENT_REVIEWS } from "./placement-reviews";

test("all product engineering marquee companies resolve to distinct official logo keys", () => {
  const seen = new Set<string>();
  for (const company of PRODUCT_COMPANIES) {
    const key = resolveCompanyLogoKey(company);
    assert.ok(key, `Expected official logo key for product company "${company}"`);
    assert.equal(seen.has(key), false, `Duplicate logo key "${key}" detected on "${company}"`);
    seen.add(key);
    assert.ok(COMPANY_LOGO_META[key], `Missing metadata for "${key}"`);
  }
});

test("all IT services and consulting marquee companies resolve to distinct official logo keys", () => {
  const seen = new Set<string>();
  for (const company of SERVICE_COMPANIES) {
    const key = resolveCompanyLogoKey(company);
    assert.ok(key, `Expected official logo key for service company "${company}"`);
    assert.equal(seen.has(key), false, `Duplicate logo key "${key}" detected on "${company}"`);
    seen.add(key);
    assert.ok(COMPANY_LOGO_META[key], `Missing metadata for "${key}"`);
  }
});

test("product and service marquee tracks share zero duplicate logo keys", () => {
  const productKeys = new Set(PRODUCT_COMPANIES.map((c) => resolveCompanyLogoKey(c)));
  for (const serviceCompany of SERVICE_COMPANIES) {
    const key = resolveCompanyLogoKey(serviceCompany);
    assert.equal(productKeys.has(key), false, `Unexpected overlap for "${serviceCompany}"`);
  }
});

test("all placement review companies also resolve cleanly to official logo metadata", () => {
  for (const review of PLACEMENT_REVIEWS) {
    const meta = getCompanyLogoMeta(review.company);
    assert.ok(meta, `Missing logo metadata for review company "${review.company}"`);
  }
});

test("company logo resolution normalizes spacing/casing and rejects unknown companies cleanly", () => {
  assert.equal(resolveCompanyLogoKey(" tech mahindra "), "tech-mahindra");
  assert.equal(resolveCompanyLogoKey("HCL Tech"), "hcltech");
  assert.equal(resolveCompanyLogoKey("nvidia"), "nvidia");
  assert.equal(resolveCompanyLogoKey("Unknown Startup"), null);
  assert.equal(resolveCompanyLogoKey(""), null);
});
