import axios from "axios";
import { normalizeRemoteOptions } from "./channelManagerNormalize.js";

export { normalizeRemoteOptions };

const api = axios.create({
  baseURL: import.meta.env.VITE_APP_API_BASE,
  withCredentials: true,
});

const base = "/api/channex";

export const getChannelStatus = async () => {
  const res = await api.get(`${base}/status`);
  return res.data;
};

export const testChannelConnection = async (body = {}) => {
  const res = await api.post(`${base}/test-connection`, body);
  return res.data;
};

export const listRemoteRoomTypes = async (propertyId) => {
  const res = await api.get(`${base}/room-types`, {
    params: propertyId ? { propertyId } : undefined,
  });
  return {
    ...res.data,
    data: normalizeRemoteOptions(res.data?.data),
  };
};

export const listRemoteRatePlans = async (propertyId) => {
  const res = await api.get(`${base}/rate-plans`, {
    params: propertyId ? { propertyId } : undefined,
  });
  return {
    ...res.data,
    data: normalizeRemoteOptions(res.data?.data),
  };
};

export const saveChannelMapping = async (payload) => {
  const res = await api.put(`${base}/mapping`, payload);
  return res.data;
};

export const ownerApproveChannel = async () => {
  const res = await api.post(`${base}/owner-approve`, {});
  return res.data;
};

export const setChannelEnabled = async (enabled) => {
  const res = await api.post(`${base}/enable`, { enabled: Boolean(enabled) });
  return res.data;
};

export const triggerFullSync = async (days) => {
  const res = await api.post(`${base}/sync-full`, { days: Number(days) });
  return res.data;
};

export const listChannelJobs = async () => {
  const res = await api.get(`${base}/jobs`);
  return res.data;
};

export const reprocessChannelJob = async (jobId) => {
  const res = await api.post(`${base}/jobs/${jobId}/reprocess`);
  return res.data;
};

export const TRANSERVE_ROOM_CATEGORIES = Object.freeze([
  "Deluxe",
  "Super Deluxe",
  "Suite",
  "Standard",
  "Executive",
]);

export const FULL_SYNC_HORIZONS = Object.freeze([90, 180, 365]);
