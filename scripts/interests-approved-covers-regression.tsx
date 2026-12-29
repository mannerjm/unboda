import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import InterestedAnalysesList, { type SavedAnalysis } from "../app/components/InterestedAnalysesList";
import { listPeriodCatalogProducts, listTopicCatalogProducts } from "../app/lib/premiumCatalog";
import type { InterestedAnalysisCurrentState, InterestedAnalysisRecord } from "../app/lib/interestedAnalyses/server";
import { COMPATIBILITY_INTEREST_CARDS } from "../app/lib/interestedAnalyses/compatibilityCatalog";
import { getWealthStorefrontCopy } from "../app/lib/wealthStorefrontCopy";
import { getEditorialProductCover } from "../app/lib/editorialProductCover";
import { getNewYearArtwork, newYearTargetYear } from "../app/lib/newYearFortune";
import { getKoreaEvaluationDate } from "../app/lib/evaluationContext";

const record = (productId: string, num: number): InterestedAnalysisRecord => ({
  id: "test-record-" + num, userId: "u", profileId: "profile",
  productId, createdAt: "2026-11-16T10:00:00Z", updatedAt: "2026-11-16T10:00:00Z",
});
const state = (productId: string): InterestedAnalysisCurrentState => ({
  productId, isSaved: true, ownsCurrentEdition: false, currentEditionKey: null,
  hasAnyActiveOwnedEdition: false, latestOwnedEditionKey: null,
});
// Render every published bookmark kind, including already-saved records.
const allProducts = [...listTopicCatalogProducts(), ...listPeriodCatalogProducts()];
const allSaved: SavedAnalysis[] = [
  ...allProducts.map((product, i): SavedAnalysis => ({
    kind: "premium", record: record(product.id, i + 10), product, currentState: state(product.id),
  })),
  ...COMPATIBILITY_INTEREST_CARDS.map((compatibility, i): SavedAnalysis => ({
    kind: "compatibility", record: record(compatibility.productId, i + 100), compatibility,
  })),
];
for (const item of allSaved) {
  const id = item.kind === "premium" ? item.product.id
    : item.record.productId === "compatibility-family-parent-child" ? "compatibility-family" : item.record.productId;
  const wealth = getWealthStorefrontCopy(id);
  const direct = allProducts.some(product => product.id === id && product.id !== "new-year-fortune") || id.startsWith("compatibility-");
  const [year, month] = getKoreaEvaluationDate().split("-").map(Number);
  const seasonal = id === "new-year-fortune" ? getNewYearArtwork(newYearTargetYear({year, month})) : null;
  const expected = seasonal?.src ?? wealth?.coverSrc ?? (id === "relationship-current" ? "/images/generated-covers/approved-v2/relationship-current-v3.webp" : `/images/generated-covers/${direct ? "approved-v2/" : ""}${id}.webp`);
  assert.ok(seasonal || wealth || getEditorialProductCover(id), "Missing shared cover: " + id);
  assert.ok(readFileSync("public" + expected).length > 0, "Missing approved asset: " + id);
  const card = renderToStaticMarkup(<InterestedAnalysesList analyses={[item]} profileId="profile" />);
  assert.ok(card.includes('data-interest-product-cover="' + id + '"'), "Wrong cover ID: " + id);
  assert.ok((card.includes(expected) || card.includes(encodeURIComponent(expected))), "Wrong cover asset: " + id);
  assert.ok(card.includes("aspect-[4/3]") && card.includes("object-contain object-center"), "Cover must be uncropped: " + id);
  assert.ok(!card.includes("from-black/80"), "Do not overlay the old title on approved art: " + id);
}
console.log("interests-approved-covers: " + allSaved.length + " saved card variants use approved artwork");
