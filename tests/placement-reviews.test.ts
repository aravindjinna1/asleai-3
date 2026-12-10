import { describe, expect, it } from "vitest";
import {
  cyclePlacementReviewIndex,
  filterPlacementReviews,
  getCompanyMonogram,
  PLACEMENT_REVIEWS
} from "../client/shared/placement-reviews";

describe("placement-reviews dataset & helpers", () => {
  it("includes requested product and service/Big 4 consulting firms", () => {
    const companies = new Set(PLACEMENT_REVIEWS.map((r) => r.company));
    for (const required of [
      "Google",
      "Amazon",
      "Apple",
      "Perplexity",
      "NVIDIA",
      "Deloitte",
      "KPMG",
      "EY"
    ]) {
      expect(companies.has(required)).toBe(true);
    }
  });

  it("covers diverse candidates across US, Germany, UK, India, Afghanistan, China, and Japan", () => {
    const geoText = PLACEMENT_REVIEWS.map((r) => `${r.country} ${r.city}`).join(" | ");
    for (const region of [
      "United States",
      "Germany",
      "United Kingdom",
      "India",
      "Afghanistan",
      "China",
      "Japan"
    ]) {
      expect(geoText).toContain(region);
    }
  });

  it("ensures every review has role, story, rounds, workflow, and breakthrough copy", () => {
    for (const review of PLACEMENT_REVIEWS) {
      expect(review.name.trim().length).toBeGreaterThan(2);
      expect(review.role.trim().length).toBeGreaterThan(4);
      expect(review.shortQuote.trim().length).toBeGreaterThan(20);
      expect(review.fullStory.trim().length).toBeGreaterThan(50);
      expect(review.roundsCleared.trim().length).toBeGreaterThan(5);
      expect(review.workflowUsed.trim().length).toBeGreaterThan(5);
      expect(review.breakthrough.trim().length).toBeGreaterThan(10);
    }
  });

  it("filters accurately between product and consulting hiring tracks", () => {
    const all = filterPlacementReviews(PLACEMENT_REVIEWS, "all");
    const product = filterPlacementReviews(PLACEMENT_REVIEWS, "product");
    const consulting = filterPlacementReviews(PLACEMENT_REVIEWS, "consulting");

    expect(all.length).toBe(PLACEMENT_REVIEWS.length);
    expect(product.length).toBeGreaterThanOrEqual(5);
    expect(consulting.length).toBeGreaterThanOrEqual(4);
    expect(product.length + consulting.length).toBe(all.length);
    expect(product.every((r) => r.track === "product")).toBe(true);
    expect(consulting.every((r) => r.track === "consulting")).toBe(true);
  });

  it("cycles modal indices cleanly with wrap-around", () => {
    expect(cyclePlacementReviewIndex(12, 0, -1)).toBe(11);
    expect(cyclePlacementReviewIndex(12, 11, 1)).toBe(0);
    expect(cyclePlacementReviewIndex(12, 4, 1)).toBe(5);
    expect(cyclePlacementReviewIndex(0, 0, 1)).toBe(-1);
  });

  it("formats crisp 2-3 character company monograms", () => {
    expect(getCompanyMonogram("EY")).toBe("EY");
    expect(getCompanyMonogram("TCS")).toBe("TCS");
    expect(getCompanyMonogram("Google")).toBe("GO");
    expect(getCompanyMonogram("Deloitte")).toBe("DE");
  });
});
