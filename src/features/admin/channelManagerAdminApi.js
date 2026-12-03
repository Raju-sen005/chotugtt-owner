import axios from "axios";

const API = import.meta.env.VITE_APP_API_BASE;

const withCreds = { withCredentials: true };

export const listEligibleHotels = async (params = {}) => {
  const res = await axios.get(`${API}/admin/channel-manager/eligible-hotels`, {
    ...withCreds,
    params,
  });
  return res.data;
};

export const getHotelProvisioningDetail = async (hotelId) => {
  const res = await axios.get(
    `${API}/admin/channel-manager/hotels/${hotelId}`,
    withCreds,
  );
  return res.data;
};

export const getHotelCatalog = async (hotelId, propertyId) => {
  const res = await axios.get(
    `${API}/admin/channel-manager/hotels/${hotelId}/catalog`,
    {
      ...withCreds,
      params: propertyId ? { propertyId } : undefined,
    },
  );
  return res.data;
};

export const attachProperty = async (hotelId, body) => {
  const res = await axios.post(
    `${API}/admin/channel-manager/hotels/${hotelId}/attach-property`,
    body,
    withCreds,
  );
  return res.data;
};

export const updateProvisioningStatus = async (hotelId, body) => {
  const res = await axios.patch(
    `${API}/admin/channel-manager/hotels/${hotelId}/provisioning-status`,
    body,
    withCreds,
  );
  return res.data;
};

export const PROVISIONING_STATUS_OPTIONS = Object.freeze([
  "REQUESTED",
  "PROPERTY_READY",
  "OTA_AUTHORIZATION_PENDING",
  "OTA_CHANNEL_PENDING",
  "ROOM_MAPPING_PENDING",
  "OWNER_APPROVAL_PENDING",
  "READY_FOR_SYNC",
  "ACTION_REQUIRED",
  "FAILED",
  "PAUSED",
]);
