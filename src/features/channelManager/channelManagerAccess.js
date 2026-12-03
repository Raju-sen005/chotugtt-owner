/**
 * Channel Manager access — resolved from purchased availableFeatures.
 * Granted only when the tenant has CHANNEL_MANAGER (Hotel Growth suite).
 * Never infer from plan display names or hardcoded plan IDs.
 */

import { isSubscriptionActive } from "../rooms/roomsAccess";
import {
  FEATURE_KEYS,
  hasAvailableFeature,
} from "../subscription/featureAccess";

export function hasChannelManagerAccess(user) {
  if (!user || user.role === "SUPERADMIN") return false;
  return (
    isSubscriptionActive(user) &&
    hasAvailableFeature(user, FEATURE_KEYS.CHANNEL_MANAGER)
  );
}

export function canManageChannel(user) {
  return (
    ["OWNER", "MANAGER"].includes(user?.role) &&
    hasChannelManagerAccess(user)
  );
}
