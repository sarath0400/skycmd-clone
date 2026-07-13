import assert from "node:assert/strict";
import test from "node:test";

// The pipeline's quality gate. If this fails, nothing gets deployed.
function occupancyPct(occupied, total) {
  if (total <= 0) throw new Error("total_beds must be positive");
  return Math.round((occupied / total) * 100);
}

test("occupancy is a rounded percentage", () => {
  assert.equal(occupancyPct(78, 100), 78);
  assert.equal(occupancyPct(55, 60), 92);
});

test("empty community is 0%", () => {
  assert.equal(occupancyPct(0, 50), 0);
});

test("zero total beds is rejected", () => {
  assert.throws(() => occupancyPct(10, 0), /positive/);
});
