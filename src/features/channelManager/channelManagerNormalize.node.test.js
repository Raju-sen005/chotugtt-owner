/**
 * Run: node --test src/features/channelManager/channelManagerNormalize.node.test.js
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { normalizeRemoteOptions } from "./channelManagerNormalize.js";

describe("[Unit] normalizeRemoteOptions", () => {
  it("maps id + title from Channex-shaped rows", () => {
    const rows = normalizeRemoteOptions([
      {
        id: "rt-1",
        attributes: { title: "Demo Double" },
      },
      {
        id: "rp-1",
        title: "Demo Rate Plan",
        relationships: { room_type: { data: { id: "rt-1" } } },
      },
      { attributes: { id: "rt-2", name: "Suite" } },
      null,
      { id: "" },
    ]);
    assert.equal(rows.length, 3);
    assert.deepEqual(rows[0], {
      id: "rt-1",
      title: "Demo Double",
      roomTypeId: null,
    });
    assert.equal(rows[1].roomTypeId, "rt-1");
    assert.equal(rows[2].title, "Suite");
  });
});
