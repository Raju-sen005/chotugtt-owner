/**
 * Channel Manager nav + API contract (admin frontend).
 * Does not import Vite extensionless modules (roomsAccess / channelManagerAccess).
 * Run: node --test src/features/channelManager/channelManagerAccess.node.test.js
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { HOTEL_ONLY_NAV_PATHS } from "../../components/sidebarHotelNav.js";
import {
  FEATURE_KEYS,
  hasAvailableFeature,
} from "../subscription/featureAccess.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "../..");

/** Mirrors isSubscriptionActive without importing roomsAccess. */
function isSubscriptionActive(user) {
  const expiry =
    user?.subscriptionExpiresAt ||
    user?.restaurant?.subscriptionExpiresAt ||
    null;
  const expiryMs = expiry ? new Date(expiry).getTime() : NaN;
  return (
    String(user?.subscriptionStatus || "").toUpperCase() === "ACTIVE" &&
    Number.isFinite(expiryMs) &&
    expiryMs > Date.now()
  );
}

/** Mirrors hasChannelManagerAccess / canManageChannel. */
function hasChannelManagerAccess(user) {
  if (!user || user.role === "SUPERADMIN") return false;
  return (
    isSubscriptionActive(user) &&
    hasAvailableFeature(user, FEATURE_KEYS.CHANNEL_MANAGER)
  );
}

function canManageChannel(user) {
  return (
    ["OWNER", "MANAGER"].includes(user?.role) &&
    hasChannelManagerAccess(user)
  );
}

const activeUser = (features, role = "OWNER") => ({
  role,
  subscriptionStatus: "ACTIVE",
  subscriptionExpiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  availableFeatures: features,
});

describe("[Unit] Channel Manager API constants", () => {
  it("exposes official full-sync horizons only", () => {
    const api = fs.readFileSync(
      path.join(__dirname, "channelManagerApi.js"),
      "utf8",
    );
    assert.match(api, /FULL_SYNC_HORIZONS = Object\.freeze\(\[90, 180, 365\]\)/);
    assert.match(api, /TRANSERVE_ROOM_CATEGORIES/);
    assert.match(api, /Deluxe/);
    assert.match(api, /listRemoteRoomTypes/);
    assert.match(api, /listRemoteRatePlans/);
    assert.match(api, /normalizeRemoteOptions/);
  });
});

describe("[Unit] Channel Manager entitlement helpers — five scenarios", () => {
  it("Hotel Starter only → DISABLED", () => {
    const user = activeUser([
      FEATURE_KEYS.ROOM_MANAGEMENT,
      FEATURE_KEYS.ROOM_BOOKING,
      FEATURE_KEYS.GUEST_MANAGEMENT,
      FEATURE_KEYS.ROOM_QR_ORDERING,
      FEATURE_KEYS.ROOM_FOLIO,
    ]);
    assert.equal(hasChannelManagerAccess(user), false);
    assert.equal(canManageChannel(user), false);
  });

  it("Hotel Growth only → ENABLED", () => {
    const user = activeUser([
      FEATURE_KEYS.ROOM_MANAGEMENT,
      FEATURE_KEYS.ROOM_BOOKING,
      FEATURE_KEYS.GUEST_MANAGEMENT,
      FEATURE_KEYS.ROOM_QR_ORDERING,
      FEATURE_KEYS.ROOM_FOLIO,
      FEATURE_KEYS.CHANNEL_MANAGER,
    ]);
    assert.equal(hasChannelManagerAccess(user), true);
    assert.equal(canManageChannel(user), true);
  });

  it("Resort Restaurant Starter + Hotel Growth → ENABLED", () => {
    const user = activeUser([
      FEATURE_KEYS.POS,
      FEATURE_KEYS.ROOM_BOOKING,
      FEATURE_KEYS.CHANNEL_MANAGER,
    ]);
    assert.equal(hasChannelManagerAccess(user), true);
  });

  it("Resort Restaurant Growth + Hotel Growth → ENABLED", () => {
    const user = activeUser([
      FEATURE_KEYS.CAPTAIN,
      FEATURE_KEYS.ROOM_BOOKING,
      FEATURE_KEYS.CHANNEL_MANAGER,
    ]);
    assert.equal(hasChannelManagerAccess(user), true);
  });

  it("Resort Restaurant Pro + Hotel Growth → ENABLED", () => {
    const user = activeUser([
      FEATURE_KEYS.EVENT_MANAGEMENT,
      FEATURE_KEYS.ROOM_BOOKING,
      FEATURE_KEYS.CHANNEL_MANAGER,
    ]);
    assert.equal(hasChannelManagerAccess(user), true);
  });

  it("expired subscription → DISABLED even with CHANNEL_MANAGER entitlement", () => {
    const user = {
      role: "OWNER",
      subscriptionStatus: "ACTIVE",
      subscriptionExpiresAt: new Date(Date.now() - 86_400_000).toISOString(),
      availableFeatures: [
        FEATURE_KEYS.CHANNEL_MANAGER,
        FEATURE_KEYS.ROOM_BOOKING,
      ],
    };
    assert.equal(hasChannelManagerAccess(user), false);
    assert.equal(canManageChannel(user), false);
  });

  it("ROOM_BOOKING alone does not unlock Channel Manager", () => {
    const user = activeUser([FEATURE_KEYS.ROOM_BOOKING]);
    assert.equal(hasChannelManagerAccess(user), false);
  });

  it("STAFF cannot manage channel even with entitlement", () => {
    const user = activeUser(
      [FEATURE_KEYS.CHANNEL_MANAGER, FEATURE_KEYS.ROOM_BOOKING],
      "STAFF",
    );
    assert.equal(hasChannelManagerAccess(user), true);
    assert.equal(canManageChannel(user), false);
  });
});

describe("[Source] Channel Manager wiring", () => {
  it("registers /channel-manager in hotel nav paths", () => {
    assert.ok(HOTEL_ONLY_NAV_PATHS.includes("/channel-manager"));
  });

  it("MerchantLayout mounts ChannelManagerPage behind CHANNEL_MANAGER", () => {
    const layout = fs.readFileSync(
      path.join(root, "layouts/MerchantLayout.jsx"),
      "utf8",
    );
    assert.match(layout, /ChannelManagerPage/);
    assert.match(layout, /path="\/channel-manager"/);
    assert.match(layout, /FEATURE_KEYS\.CHANNEL_MANAGER/);
  });

  it("Sidebar exposes Channel Manager via hasChannelManagerAccess", () => {
    const sidebar = fs.readFileSync(
      path.join(root, "components/Sidebar.jsx"),
      "utf8",
    );
    assert.match(sidebar, /Channel Manager/);
    assert.match(sidebar, /\/channel-manager/);
    assert.match(sidebar, /hasChannelManagerAccess/);
    assert.match(sidebar, /showChannelManager/);
  });

  it("page gates on OWNER/MANAGER + channel manager access", () => {
    const page = fs.readFileSync(
      path.join(__dirname, "ChannelManagerPage.jsx"),
      "utf8",
    );
    assert.match(page, /canManageChannel/);
    assert.match(page, /hasChannelManagerAccess/);
    assert.match(page, /triggerFullSync/);
    assert.match(page, /window\.confirm/);
  });

  it("channelManagerAccess resolves CHANNEL_MANAGER from availableFeatures", () => {
    const access = fs.readFileSync(
      path.join(__dirname, "channelManagerAccess.js"),
      "utf8",
    );
    assert.match(access, /FEATURE_KEYS\.CHANNEL_MANAGER/);
    assert.match(access, /hasAvailableFeature/);
    assert.match(access, /isSubscriptionActive/);
    assert.doesNotMatch(access, /HOTEL_GROWTH|HOTEL_STARTER|plan\.name/);
  });

  it("loads room types and rate plans via dedicated queries", () => {
    const page = fs.readFileSync(
      path.join(__dirname, "ChannelManagerPage.jsx"),
      "utf8",
    );
    assert.match(page, /channex-room-types/);
    assert.match(page, /channex-rate-plans/);
    assert.match(page, /listRemoteRoomTypes/);
    assert.match(page, /listRemoteRatePlans/);
    assert.match(page, /remoteRooms\.length/);
    assert.match(page, /remoteRates\.length/);
    assert.match(page, /No room types loaded|Select…/);
  });

  it("API client never stores Channex API keys", () => {
    const api = fs.readFileSync(
      path.join(__dirname, "channelManagerApi.js"),
      "utf8",
    );
    assert.equal(/apiKey|API_KEY|channex.*secret/i.test(api), false);
  });
});
