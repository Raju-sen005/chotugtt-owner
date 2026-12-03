import { useEffect, useState } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  AlertCircle,
  Cable,
  CheckCircle2,
  Loader2,
  MapPinned,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";
import {
  canManageChannel,
  hasChannelManagerAccess,
} from "./channelManagerAccess";
import {
  FULL_SYNC_HORIZONS,
  TRANSERVE_ROOM_CATEGORIES,
  getChannelStatus,
  listChannelJobs,
  listRemoteRatePlans,
  listRemoteRoomTypes,
  normalizeRemoteOptions,
  ownerApproveChannel,
  reprocessChannelJob,
  saveChannelMapping,
  setChannelEnabled,
  testChannelConnection,
  triggerFullSync,
} from "./channelManagerApi";

function StatusPill({ ok, label }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
        ok
          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
          : "border-amber-200 bg-amber-50 text-amber-900"
      }`}
    >
      {ok ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
      {label}
    </span>
  );
}

function EmptyRow({ children }) {
  return (
    <p className="text-sm text-[var(--text-secondary)] py-6 text-center">
      {children}
    </p>
  );
}

function ProgressStep({ done, label }) {
  return (
    <li className="flex items-center gap-2 text-sm">
      {done ? (
        <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
      ) : (
        <AlertCircle size={16} className="text-amber-600 shrink-0" />
      )}
      <span className={done ? "text-[var(--brand-navy)]" : "text-[var(--text-secondary)]"}>
        {label}
      </span>
    </li>
  );
}

export default function ChannelManagerPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [propertyId, setPropertyId] = useState("");
  const [environment, setEnvironment] = useState("staging");
  const [draftMappings, setDraftMappings] = useState([]);
  const [syncDays, setSyncDays] = useState(90);
  const [banner, setBanner] = useState(null);

  const allowed = canManageChannel(user);
  const hasChannelManager = hasChannelManagerAccess(user);

  const statusQuery = useQuery({
    queryKey: ["channex-status"],
    queryFn: getChannelStatus,
    refetchInterval: 30_000,
    enabled: allowed,
  });

  const jobsQuery = useQuery({
    queryKey: ["channex-jobs"],
    queryFn: listChannelJobs,
    refetchInterval: 20_000,
    enabled: allowed,
  });

  const mapping = statusQuery.data?.data?.mapping;
  const setup = statusQuery.data?.data?.setupProgress || {};
  const connection = statusQuery.data?.data?.connection;
  const recentLogs = statusQuery.data?.data?.recentLogs || [];
  const propertyLocked = Boolean(mapping?.propertyAssignedBySuperAdmin);
  const propertyConnected = Boolean(
    mapping?.propertyConnected || setup.propertyConnected,
  );
  const trimmedPropertyId = propertyId.trim();
  const catalogKey = propertyLocked
    ? "mapped"
    : trimmedPropertyId || "none";

  const roomTypesQuery = useQuery({
    queryKey: ["channex-room-types", catalogKey, environment],
    queryFn: () =>
      listRemoteRoomTypes(propertyLocked ? undefined : trimmedPropertyId),
    enabled: allowed && (propertyLocked ? propertyConnected : Boolean(trimmedPropertyId)),
    staleTime: 60_000,
  });

  const ratePlansQuery = useQuery({
    queryKey: ["channex-rate-plans", catalogKey, environment],
    queryFn: () =>
      listRemoteRatePlans(propertyLocked ? undefined : trimmedPropertyId),
    enabled: allowed && (propertyLocked ? propertyConnected : Boolean(trimmedPropertyId)),
    staleTime: 60_000,
  });

  const remoteRooms = roomTypesQuery.data?.data || [];
  const remoteRates = ratePlansQuery.data?.data || [];
  const remoteOptionsLoading =
    (propertyLocked ? propertyConnected : Boolean(trimmedPropertyId)) &&
    (roomTypesQuery.isFetching || ratePlansQuery.isFetching);
  const remoteOptionsError =
    roomTypesQuery.error?.response?.data?.message ||
    roomTypesQuery.error?.message ||
    ratePlansQuery.error?.response?.data?.message ||
    ratePlansQuery.error?.message ||
    null;

  useEffect(() => {
    if (!mapping) return;
    if (!propertyLocked && mapping.propertyConnected === false) {
      // Legacy path only — owners without SuperAdmin attach may still enter ID.
    }
    setDraftMappings(
      (mapping.roomMappings || []).map((row) => ({
        transserveRoomCategoryId: row.transserveRoomCategoryId,
        channexRoomTypeId: row.channexRoomTypeId,
        channexRatePlanId: row.channexRatePlanId,
        currency: row.currency || "INR",
        defaultRate: row.defaultRate ?? "",
      })),
    );
  }, [mapping?.id, mapping?.updatedAt, propertyLocked]);

  const flash = (type, message) => {
    setBanner({ type, message });
    window.setTimeout(() => setBanner(null), 5000);
  };

  const invalidateRemoteCatalog = () => {
    queryClient.invalidateQueries({ queryKey: ["channex-room-types"] });
    queryClient.invalidateQueries({ queryKey: ["channex-rate-plans"] });
  };

  const testMutation = useMutation({
    mutationFn: () =>
      testChannelConnection(
        propertyLocked || !trimmedPropertyId
          ? {}
          : { channexPropertyId: trimmedPropertyId },
      ),
    onSuccess: (data) => {
      const rooms = normalizeRemoteOptions(data?.data?.roomTypes);
      const rates = normalizeRemoteOptions(data?.data?.ratePlans);

      queryClient.setQueryData(
        ["channex-room-types", catalogKey, environment],
        { success: true, data: rooms },
      );
      queryClient.setQueryData(
        ["channex-rate-plans", catalogKey, environment],
        { success: true, data: rates },
      );

      flash(
        "success",
        `Connection successful. Loaded ${rooms.length} room type(s) and ${rates.length} rate plan(s).`,
      );
      queryClient.invalidateQueries({ queryKey: ["channex-status"] });
      invalidateRemoteCatalog();
    },
    onError: (err) => {
      flash(
        "error",
        err?.response?.data?.message || "Connection test failed",
      );
    },
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      if (!propertyLocked && !trimmedPropertyId) {
        throw new Error("Channex property ID is required");
      }
      const incomplete = draftMappings.some(
        (r) =>
          !r.transserveRoomCategoryId ||
          !r.channexRoomTypeId ||
          !r.channexRatePlanId,
      );
      if (incomplete) {
        const err = new Error(
          "Each mapping row needs a Transserve category, Channex room type, and rate plan.",
        );
        err.code = "CHANNEL_MAPPING_INCOMPLETE";
        throw err;
      }
      if (!draftMappings.length) {
        const err = new Error("Add at least one room mapping before saving.");
        err.code = "CHANNEL_MAPPING_EMPTY";
        throw err;
      }
      const payload = {
        roomMappings: draftMappings.map((r) => ({
          transserveRoomCategoryId: r.transserveRoomCategoryId,
          channexRoomTypeId: r.channexRoomTypeId,
          channexRatePlanId: r.channexRatePlanId,
          currency: r.currency || "INR",
          defaultRate:
            r.defaultRate === "" || r.defaultRate == null
              ? undefined
              : Number(r.defaultRate),
        })),
      };
      if (!propertyLocked) {
        payload.channexPropertyId = trimmedPropertyId;
        payload.environment = environment;
      }
      return saveChannelMapping(payload);
    },
    onSuccess: () => {
      flash("success", "Channel mapping saved — approve before enabling sync");
      queryClient.invalidateQueries({ queryKey: ["channex-status"] });
    },
    onError: (err) => {
      flash(
        "error",
        err?.response?.data?.message || err?.message || "Unable to save mapping",
      );
    },
  });

  const approveMutation = useMutation({
    mutationFn: () => ownerApproveChannel(),
    onSuccess: () => {
      flash("success", "Mappings approved. You can enable sync when ready.");
      queryClient.invalidateQueries({ queryKey: ["channex-status"] });
    },
    onError: (err) =>
      flash(
        "error",
        err?.response?.data?.message || "Unable to approve mappings",
      ),
  });

  const enableMutation = useMutation({
    mutationFn: (enabled) => setChannelEnabled(enabled),
    onSuccess: (_data, enabled) => {
      flash("success", enabled ? "Sync enabled" : "Sync disabled");
      queryClient.invalidateQueries({ queryKey: ["channex-status"] });
    },
    onError: (err) =>
      flash("error", err?.response?.data?.message || "Unable to update sync"),
  });

  const syncMutation = useMutation({
    mutationFn: () => triggerFullSync(syncDays),
    onSuccess: (data) => {
      flash(
        "success",
        data?.message ||
          `Full sync queued (${syncDays} days). Job ${data?.data?.jobId || ""}`,
      );
      queryClient.invalidateQueries({ queryKey: ["channex-jobs"] });
      queryClient.invalidateQueries({ queryKey: ["channex-status"] });
    },
    onError: (err) =>
      flash("error", err?.response?.data?.message || "Unable to queue sync"),
  });

  const retryMutation = useMutation({
    mutationFn: (jobId) => reprocessChannelJob(jobId),
    onSuccess: () => {
      flash("success", "Job requeued");
      queryClient.invalidateQueries({ queryKey: ["channex-jobs"] });
    },
    onError: (err) =>
      flash("error", err?.response?.data?.message || "Unable to requeue job"),
  });

  const addMappingRow = () => {
    if (!remoteRooms.length || !remoteRates.length) {
      flash(
        "error",
        propertyConnected || trimmedPropertyId
          ? "Load Channex room types and rate plans before adding a mapping row."
          : "Wait for Transserve to attach your Channex property, then test connection.",
      );
      return;
    }
    setDraftMappings((prev) => [
      ...prev,
      {
        transserveRoomCategoryId: "Deluxe",
        channexRoomTypeId: remoteRooms[0]?.id || "",
        channexRatePlanId: remoteRates[0]?.id || "",
        currency: "INR",
        defaultRate: "",
      },
    ]);
  };

  const updateRow = (idx, patch) => {
    setDraftMappings((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)),
    );
  };

  const removeRow = (idx) => {
    setDraftMappings((prev) => prev.filter((_, i) => i !== idx));
  };

  const confirmFullSync = () => {
    const ok = window.confirm(
      `Queue a full Channex inventory sync for ${syncDays} days?\n\nThis runs in the background and does not confirm OTA channel propagation by itself.`,
    );
    if (ok) syncMutation.mutate();
  };

  const loading = statusQuery.isLoading;
  const canApprove =
    Boolean(setup.roomMappingComplete || mapping?.mappingComplete) &&
    !mapping?.ownerApproved;
  const canEnable =
    Boolean(mapping?.ownerApproved) &&
    Boolean(setup.otaReadinessComplete || mapping?.otaReadinessChecklistCompleted) &&
    Boolean(mapping?.mappingComplete) &&
    !mapping?.syncEnabled;

  if (!hasChannelManager) {
    return <Navigate to="/" replace />;
  }

  if (!allowed) {
    return (
      <div className="p-6 max-w-3xl">
        <div className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-6">
          <ShieldAlert className="text-[var(--brand-primary)] mb-3" />
          <h1 className="font-display text-xl text-[var(--brand-navy)]">
            Channel Manager
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Only restaurant owners and managers can configure OTA channel
            mappings.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--brand-primary)]">
          Hotel / Resort
        </p>
        <h1 className="font-display text-2xl md:text-3xl text-[var(--brand-navy)]">
          Channel Manager
        </h1>
        <p className="text-sm text-[var(--text-secondary)] max-w-2xl">
          Review the property Transserve attached, map rooms, approve, then
          enable sync. OTA reservations appear in Bookings for this hotel only.
        </p>
      </header>

      {banner ? (
        <div
          className={`rounded-[14px] border px-4 py-3 text-sm ${
            banner.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-900"
          }`}
        >
          {banner.message}
        </div>
      ) : null}

      {loading ? (
        <div className="flex items-center gap-2 text-[var(--text-secondary)]">
          <Loader2 className="animate-spin" size={18} /> Loading channel status…
        </div>
      ) : null}

      {/* Setup progress */}
      <section className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <h2 className="font-display text-lg text-[var(--brand-navy)]">
          Setup progress
        </h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Status:{" "}
          <span className="font-semibold text-[var(--brand-navy)]">
            {setup.provisioningStatus || mapping?.provisioningStatus || "REQUESTED"}
          </span>
        </p>
        <p className="text-sm font-medium text-[var(--brand-navy)]">
          Next: {setup.nextAction || mapping?.nextAction || "Review setup."}
        </p>
        <ul className="space-y-2">
          <ProgressStep
            done={propertyConnected}
            label="Property connected by Transserve"
          />
          <ProgressStep
            done={Boolean(setup.roomMappingComplete || mapping?.mappingComplete)}
            label="Room / rate mappings complete"
          />
          <ProgressStep
            done={Boolean(
              setup.otaReadinessComplete ||
                mapping?.otaReadinessChecklistCompleted,
            )}
            label="OTA authorization readiness (Transserve)"
          />
          <ProgressStep
            done={Boolean(mapping?.ownerApproved)}
            label="Owner approval"
          />
          <ProgressStep
            done={Boolean(mapping?.syncEnabled)}
            label="Sync enabled"
          />
        </ul>
        {(setup.provisioningStatus === "OTA_AUTHORIZATION_PENDING" ||
          mapping?.provisioningStatus === "OTA_AUTHORIZATION_PENDING") && (
          <p className="text-sm text-[var(--text-secondary)] rounded-[14px] bg-[var(--surface-muted)] p-3">
            Authorize your OTA account (for example Booking.com Extranet) when
            Transserve requests it. Do not create OTA channels yourself in this
            phase.
          </p>
        )}
      </section>

      {/* Connection */}
      <section className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg text-[var(--brand-navy)] flex items-center gap-2">
            <Cable size={18} /> Connection
          </h2>
          <div className="flex flex-wrap gap-2">
            <StatusPill
              ok={Boolean(connection?.apiKeyConfigured)}
              label={
                connection?.apiKeyConfigured
                  ? `API ready (${connection?.environmentHint || "custom"})`
                  : "API key not configured on server"
              }
            />
            <StatusPill
              ok={propertyConnected}
              label={
                propertyConnected
                  ? "Property connected"
                  : "Waiting for Transserve"
              }
            />
            <StatusPill
              ok={Boolean(mapping?.syncEnabled)}
              label={mapping?.syncEnabled ? "Sync on" : "Sync off"}
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
          <div className="rounded-[14px] bg-[var(--surface-muted)] p-3">
            <p className="text-xs text-[var(--text-secondary)]">Property</p>
            <p className="font-semibold text-[var(--brand-navy)]">
              {propertyConnected
                ? propertyLocked
                  ? "Connected by Transserve"
                  : "Connected"
                : "Not connected"}
            </p>
          </div>
          <div className="rounded-[14px] bg-[var(--surface-muted)] p-3">
            <p className="text-xs text-[var(--text-secondary)]">Last outbound sync</p>
            <p className="font-semibold text-[var(--brand-navy)]">
              {mapping?.lastSuccessfulSyncAt
                ? new Date(mapping.lastSuccessfulSyncAt).toLocaleString()
                : "—"}
            </p>
          </div>
          <div className="rounded-[14px] bg-[var(--surface-muted)] p-3">
            <p className="text-xs text-[var(--text-secondary)]">Jobs</p>
            <p className="font-semibold text-[var(--brand-navy)]">
              Pending {statusQuery.data?.data?.pendingJobCount ?? 0} · Failed{" "}
              {statusQuery.data?.data?.failedJobCount ?? 0}
            </p>
          </div>
        </div>

        {mapping?.lastErrorMessage ? (
          <p className="text-sm text-rose-700">
            Last error: {mapping.lastErrorCode} — {mapping.lastErrorMessage}
          </p>
        ) : null}
      </section>

      {/* Mapping */}
      <section className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <h2 className="font-display text-lg text-[var(--brand-navy)] flex items-center gap-2">
          <MapPinned size={18} /> Room & rate mapping
        </h2>

        {propertyLocked ? (
          <p className="text-sm text-[var(--text-secondary)]">
            Your Channex property was assigned by Transserve and cannot be
            changed here. Map room categories, then approve before enabling
            sync.
          </p>
        ) : (
          <>
            <p className="text-sm text-[var(--text-secondary)]">
              API keys stay on the server. Enter an explicit Channex property ID
              only if Transserve has not attached one yet.
            </p>
            <div className="grid md:grid-cols-2 gap-4">
              <Input
                label="Channex property ID"
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
                placeholder="UUID from Channex"
              />
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-[var(--text-primary)]">
                  Environment
                </span>
                <select
                  className="w-full min-h-12 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] px-3"
                  value={environment}
                  onChange={(e) => setEnvironment(e.target.value)}
                >
                  <option value="staging">staging</option>
                  <option value="production">production</option>
                </select>
              </label>
            </div>
          </>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={
              testMutation.isPending ||
              (!propertyLocked && !trimmedPropertyId && !propertyConnected)
            }
            onClick={() => testMutation.mutate()}
          >
            {testMutation.isPending ? (
              <Loader2 className="animate-spin" size={16} />
            ) : (
              <RefreshCw size={16} />
            )}
            Test connection
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={remoteOptionsLoading}
            onClick={() => invalidateRemoteCatalog()}
          >
            Refresh room types & rates
          </Button>
          <Button type="button" variant="secondary" onClick={addMappingRow}>
            Add room mapping
          </Button>
          <Button
            type="button"
            disabled={
              saveMutation.isPending ||
              (!propertyLocked && !trimmedPropertyId) ||
              (propertyLocked && !propertyConnected) ||
              !draftMappings.length
            }
            onClick={() => saveMutation.mutate()}
          >
            Save mapping
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={approveMutation.isPending || !canApprove}
            onClick={() => approveMutation.mutate()}
          >
            {approveMutation.isPending ? (
              <Loader2 className="animate-spin" size={16} />
            ) : (
              <CheckCircle2 size={16} />
            )}
            Approve mappings
          </Button>
          <Button
            type="button"
            variant={mapping?.syncEnabled ? "danger" : "primary"}
            disabled={
              enableMutation.isPending ||
              (!mapping?.syncEnabled && !canEnable)
            }
            onClick={() => enableMutation.mutate(!mapping?.syncEnabled)}
          >
            {mapping?.syncEnabled ? "Disable sync" : "Enable sync"}
          </Button>
        </div>

        {!propertyConnected && !trimmedPropertyId ? (
          <p className="text-sm text-[var(--text-secondary)]">
            Waiting for Transserve to attach your Channex property.
          </p>
        ) : remoteOptionsLoading ? (
          <p className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            <Loader2 className="animate-spin" size={16} />
            Loading Channex room types and rate plans…
          </p>
        ) : remoteOptionsError ? (
          <p className="text-sm text-rose-700">
            Unable to load Channex catalog: {remoteOptionsError}
          </p>
        ) : (
          <p className="text-sm text-[var(--text-secondary)]">
            Loaded {remoteRooms.length} room type(s) and {remoteRates.length}{" "}
            rate plan(s) for this property.
          </p>
        )}

        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left text-[var(--text-secondary)] border-b border-[var(--border)]">
                <th className="py-2 pr-3">Transserve category</th>
                <th className="py-2 pr-3">Channex room type</th>
                <th className="py-2 pr-3">Channex rate plan</th>
                <th className="py-2 pr-3">Currency</th>
                <th className="py-2 pr-3">Default rate</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {draftMappings.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <EmptyRow>
                      No mappings yet. Load room types/rate plans, then add a
                      row.
                    </EmptyRow>
                  </td>
                </tr>
              ) : (
                draftMappings.map((row, idx) => (
                  <tr key={idx} className="border-b border-[var(--border)]">
                    <td className="py-2 pr-3">
                      <select
                        className="min-h-12 w-full rounded-[14px] border border-[var(--border)] px-2"
                        value={row.transserveRoomCategoryId}
                        onChange={(e) =>
                          updateRow(idx, {
                            transserveRoomCategoryId: e.target.value,
                          })
                        }
                      >
                        {TRANSERVE_ROOM_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 pr-3">
                      <select
                        className="min-h-12 w-full rounded-[14px] border border-[var(--border)] px-2"
                        value={row.channexRoomTypeId || ""}
                        onChange={(e) =>
                          updateRow(idx, {
                            channexRoomTypeId: e.target.value,
                            channexRatePlanId: "",
                          })
                        }
                        disabled={!remoteRooms.length && !row.channexRoomTypeId}
                      >
                        <option value="">
                          {remoteRooms.length ? "Select…" : "No room types loaded"}
                        </option>
                        {remoteRooms.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.title || r.id}
                          </option>
                        ))}
                        {row.channexRoomTypeId &&
                        !remoteRooms.some(
                          (r) => r.id === row.channexRoomTypeId,
                        ) ? (
                          <option value={row.channexRoomTypeId}>
                            Saved · {row.channexRoomTypeId}
                          </option>
                        ) : null}
                      </select>
                    </td>
                    <td className="py-2 pr-3">
                      <select
                        className="min-h-12 w-full rounded-[14px] border border-[var(--border)] px-2"
                        value={row.channexRatePlanId || ""}
                        onChange={(e) =>
                          updateRow(idx, { channexRatePlanId: e.target.value })
                        }
                        disabled={!remoteRates.length && !row.channexRatePlanId}
                      >
                        <option value="">
                          {remoteRates.length ? "Select…" : "No rate plans loaded"}
                        </option>
                        {remoteRates.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.title || r.id}
                          </option>
                        ))}
                        {row.channexRatePlanId &&
                        !remoteRates.some(
                          (r) => r.id === row.channexRatePlanId,
                        ) ? (
                          <option value={row.channexRatePlanId}>
                            Saved · {row.channexRatePlanId}
                          </option>
                        ) : null}
                      </select>
                    </td>
                    <td className="py-2 pr-3">
                      <input
                        className="min-h-12 w-full rounded-[14px] border border-[var(--border)] px-2"
                        value={row.currency || "INR"}
                        onChange={(e) =>
                          updateRow(idx, { currency: e.target.value })
                        }
                        maxLength={8}
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <input
                        className="min-h-12 w-full rounded-[14px] border border-[var(--border)] px-2"
                        value={row.defaultRate}
                        onChange={(e) =>
                          updateRow(idx, { defaultRate: e.target.value })
                        }
                        inputMode="decimal"
                        placeholder="Optional"
                      />
                    </td>
                    <td className="py-2">
                      <Button
                        type="button"
                        variant="tertiary"
                        onClick={() => removeRow(idx)}
                      >
                        Remove
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Sync */}
      <section className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <h2 className="font-display text-lg text-[var(--brand-navy)] flex items-center gap-2">
          <RefreshCw size={18} /> Sync management
        </h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Inventory sync does not run during provisioning or approval. Queue a
          sync only after you explicitly enable Channel Manager.
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="mb-1.5 block font-medium">Horizon (days)</span>
            <select
              className="min-h-12 rounded-[14px] border border-[var(--border)] px-3"
              value={syncDays}
              onChange={(e) => setSyncDays(Number(e.target.value))}
            >
              {FULL_SYNC_HORIZONS.map((d) => (
                <option key={d} value={d}>
                  {d} days
                </option>
              ))}
            </select>
          </label>
          <Button
            type="button"
            disabled={syncMutation.isPending || !mapping?.syncEnabled}
            onClick={confirmFullSync}
          >
            Queue full sync
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left text-[var(--text-secondary)] border-b border-[var(--border)]">
                <th className="py-2 pr-3">Job</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Attempts</th>
                <th className="py-2 pr-3">Error</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {(jobsQuery.data?.data || []).length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <EmptyRow>No sync jobs yet.</EmptyRow>
                  </td>
                </tr>
              ) : (
                (jobsQuery.data?.data || []).map((job) => (
                  <tr key={job.id} className="border-b border-[var(--border)]">
                    <td className="py-2 pr-3 font-medium">{job.jobType}</td>
                    <td className="py-2 pr-3">{job.status}</td>
                    <td className="py-2 pr-3">{job.attempts}</td>
                    <td className="py-2 pr-3 text-[var(--text-secondary)]">
                      {job.lastErrorCode || "—"}
                    </td>
                    <td className="py-2">
                      {["dead", "failed"].includes(job.status) ? (
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={retryMutation.isPending}
                          onClick={() => retryMutation.mutate(job.id)}
                        >
                          Retry
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div>
          <h3 className="font-semibold text-[var(--brand-navy)] mb-2">
            Recent sync activity
          </h3>
          {recentLogs.length === 0 ? (
            <EmptyRow>No sync log entries yet.</EmptyRow>
          ) : (
            <ul className="space-y-2 text-sm">
              {recentLogs.slice(0, 12).map((log) => (
                <li
                  key={log.id}
                  className="rounded-[14px] border border-[var(--border)] px-3 py-2 flex flex-wrap justify-between gap-2"
                >
                  <span>
                    {log.direction} · {log.action} · {log.status}
                  </span>
                  <span className="text-[var(--text-secondary)]">
                    {log.createdAt
                      ? new Date(log.createdAt).toLocaleString()
                      : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <p className="text-sm text-[var(--text-secondary)]">
        OTA bookings are shown in{" "}
        <a className="text-[var(--brand-primary)] font-semibold" href="/bookings">
          Bookings
        </a>{" "}
        with an OTA badge — same RoomBooking lifecycle as direct reservations.
      </p>
    </div>
  );
}
