import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Cable,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Search,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Button from "../../components/ui/Button";
import Input from "../../components/ui/Input";
import {
  PROVISIONING_STATUS_OPTIONS,
  attachProperty,
  getHotelCatalog,
  getHotelProvisioningDetail,
  listEligibleHotels,
  updateProvisioningStatus,
} from "./channelManagerAdminApi";

function Banner({ banner }) {
  if (!banner) return null;
  return (
    <div
      className={`rounded-[14px] border px-4 py-3 text-sm ${
        banner.type === "success"
          ? "border-emerald-200 bg-emerald-50 text-emerald-900"
          : "border-rose-200 bg-rose-50 text-rose-900"
      }`}
    >
      {banner.message}
    </div>
  );
}

function EligibleHotelsList() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [plan, setPlan] = useState("all");
  const [provisioningStatus, setProvisioningStatus] = useState("all");
  const [page, setPage] = useState(1);

  const query = useQuery({
    queryKey: [
      "admin-cm-eligible",
      search,
      plan,
      provisioningStatus,
      page,
    ],
    queryFn: () =>
      listEligibleHotels({
        search: search.trim() || undefined,
        plan,
        provisioningStatus,
        page,
        limit: 20,
      }),
    keepPreviousData: true,
  });

  const rows = query.data?.data || [];
  const pagination = query.data?.pagination || {};

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--brand-primary)]">
          SuperAdmin
        </p>
        <h1 className="font-display text-2xl md:text-3xl text-[var(--brand-navy)]">
          Channel Manager provisioning
        </h1>
        <p className="text-sm text-[var(--text-secondary)] max-w-2xl">
          Attach an explicit Channex property for Hotel Growth tenants. Owners
          approve mappings before sync is enabled. No ARI sync runs during
          provisioning.
        </p>
      </header>

      <div className="grid gap-3 md:grid-cols-4">
        <div className="md:col-span-2 relative">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)]"
          />
          <input
            className="w-full min-h-12 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] pl-10 pr-3"
            placeholder="Filter by hotel name"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <select
          className="min-h-12 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] px-3"
          value={plan}
          onChange={(e) => {
            setPlan(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">All CM-eligible plans</option>
          <option value="HOTEL_GROWTH">HOTEL_GROWTH</option>
          <option value="PLUS">PLUS (legacy)</option>
        </select>
        <select
          className="min-h-12 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] px-3"
          value={provisioningStatus}
          onChange={(e) => {
            setProvisioningStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">All statuses</option>
          <option value="UNPROVISIONED">UNPROVISIONED</option>
          {PROVISIONING_STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
          <option value="ACTIVE">ACTIVE</option>
          <option value="READY_FOR_SYNC">READY_FOR_SYNC</option>
        </select>
      </div>

      {query.isLoading ? (
        <p className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
          <Loader2 className="animate-spin" size={16} /> Loading hotels…
        </p>
      ) : null}

      {query.error ? (
        <Banner
          banner={{
            type: "error",
            message:
              query.error?.response?.data?.message ||
              "Unable to load eligible hotels",
          }}
        />
      ) : null}

      <div className="overflow-x-auto rounded-[18px] border border-[var(--border)] bg-[var(--surface)]">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="text-left text-[var(--text-secondary)] border-b border-[var(--border)]">
              <th className="px-4 py-3">Hotel</th>
              <th className="px-4 py-3">Plan</th>
              <th className="px-4 py-3">Subscription</th>
              <th className="px-4 py-3">Provisioning</th>
              <th className="px-4 py-3">Mappings</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-8 text-center text-[var(--text-secondary)]"
                >
                  No CHANNEL_MANAGER-entitled hotels match these filters.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={row.id}
                  className="border-b border-[var(--border)] last:border-0"
                >
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[var(--brand-navy)]">
                      {row.name}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] break-all">
                      {row.id}
                    </p>
                  </td>
                  <td className="px-4 py-3">{row.subscriptionPlan}</td>
                  <td className="px-4 py-3">{row.subscriptionStatus}</td>
                  <td className="px-4 py-3">
                    {row.mapping?.hasProperty
                      ? row.provisioningStatus
                      : "UNPROVISIONED"}
                  </td>
                  <td className="px-4 py-3">
                    {row.mapping?.roomMappingCount ?? 0}
                    {row.mapping?.mappingComplete ? " · complete" : ""}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() =>
                        navigate(`/super-admin/channel-manager/${row.id}`)
                      }
                    >
                      Open
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-[var(--text-secondary)]">
          Page {pagination.page || page} of {pagination.totalPages || 1} ·{" "}
          {pagination.total ?? rows.length} hotels
        </p>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={
              Boolean(pagination.totalPages) &&
              page >= Number(pagination.totalPages)
            }
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}

function HotelProvisioningDetail() {
  const { hotelId } = useParams();
  const queryClient = useQueryClient();
  const [banner, setBanner] = useState(null);
  const [propertyId, setPropertyId] = useState("");
  const [environment, setEnvironment] = useState("staging");
  const [notifyOwner, setNotifyOwner] = useState(true);
  const [otaReady, setOtaReady] = useState(false);
  const [otaNotes, setOtaNotes] = useState("");
  const [statusDraft, setStatusDraft] = useState("");

  const flash = (type, message) => {
    setBanner({ type, message });
    window.setTimeout(() => setBanner(null), 6000);
  };

  const detailQuery = useQuery({
    queryKey: ["admin-cm-hotel", hotelId],
    queryFn: () => getHotelProvisioningDetail(hotelId),
    enabled: Boolean(hotelId),
  });

  const hotel = detailQuery.data?.data?.hotel;
  const mapping = detailQuery.data?.data?.mapping;
  const actionable = detailQuery.data?.data?.actionableProvisioning;
  const nextAction = detailQuery.data?.data?.nextAction;

  const catalogQuery = useQuery({
    queryKey: [
      "admin-cm-catalog",
      hotelId,
      mapping?.channexPropertyId || propertyId.trim(),
    ],
    queryFn: () =>
      getHotelCatalog(
        hotelId,
        mapping?.channexPropertyId || propertyId.trim() || undefined,
      ),
    enabled: Boolean(
      hotelId && (mapping?.channexPropertyId || propertyId.trim()),
    ),
    staleTime: 60_000,
  });

  const attachMutation = useMutation({
    mutationFn: () =>
      attachProperty(hotelId, {
        channexPropertyId: propertyId.trim(),
        environment,
        notifyOwner,
        otaReadinessChecklistCompleted: otaReady,
        otaReadinessNotes: otaNotes,
      }),
    onSuccess: (data) => {
      flash("success", data?.message || "Property attached");
      setPropertyId("");
      queryClient.invalidateQueries({ queryKey: ["admin-cm-hotel", hotelId] });
      queryClient.invalidateQueries({ queryKey: ["admin-cm-eligible"] });
      queryClient.invalidateQueries({ queryKey: ["admin-cm-catalog", hotelId] });
    },
    onError: (err) =>
      flash(
        "error",
        err?.response?.data?.message || "Unable to attach property",
      ),
  });

  const statusMutation = useMutation({
    mutationFn: () =>
      updateProvisioningStatus(hotelId, {
        provisioningStatus: statusDraft || mapping?.provisioningStatus,
        otaReadinessChecklistCompleted: otaReady,
        otaReadinessNotes: otaNotes,
      }),
    onSuccess: (data) => {
      flash("success", "Provisioning status updated");
      queryClient.invalidateQueries({ queryKey: ["admin-cm-hotel", hotelId] });
      if (data?.data?.provisioningStatus) {
        setStatusDraft(data.data.provisioningStatus);
      }
    },
    onError: (err) =>
      flash(
        "error",
        err?.response?.data?.message || "Unable to update status",
      ),
  });

  const statusValue = useMemo(
    () => statusDraft || mapping?.provisioningStatus || "REQUESTED",
    [statusDraft, mapping?.provisioningStatus],
  );

  if (detailQuery.isLoading) {
    return (
      <p className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
        <Loader2 className="animate-spin" size={16} /> Loading hotel…
      </p>
    );
  }

  if (detailQuery.error || !hotel) {
    return (
      <div className="space-y-4">
        <Link
          to="/super-admin/channel-manager"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--brand-primary)]"
        >
          <ArrowLeft size={16} /> Back to list
        </Link>
        <Banner
          banner={{
            type: "error",
            message:
              detailQuery.error?.response?.data?.message || "Hotel not found",
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Link
        to="/super-admin/channel-manager"
        className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--brand-primary)]"
      >
        <ArrowLeft size={16} /> Back to list
      </Link>

      <header className="space-y-1">
        <h1 className="font-display text-2xl text-[var(--brand-navy)]">
          {hotel.name}
        </h1>
        <p className="text-sm text-[var(--text-secondary)] break-all">
          Tenant {hotel.id} · {hotel.subscriptionPlan} ·{" "}
          {hotel.subscriptionStatus}
        </p>
        <p className="text-sm text-[var(--text-secondary)]">{nextAction}</p>
      </header>

      <Banner banner={banner} />

      {!actionable ? (
        <div className="rounded-[18px] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          Provisioning controls are disabled until this tenant has an active
          CHANNEL_MANAGER entitlement and active subscription.
        </div>
      ) : null}

      <section className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <h2 className="font-display text-lg text-[var(--brand-navy)] flex items-center gap-2">
          <Cable size={18} /> Manual property attachment
        </h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Enter an explicit Channex Property ID. Never auto-selects Demo
          Property. Validates via getProperty() before save.
        </p>
        {mapping?.channexPropertyId ? (
          <p className="text-sm">
            Current property:{" "}
            <span className="font-semibold break-all">
              {mapping.channexPropertyId}
            </span>{" "}
            ({mapping.environment}) · status{" "}
            <span className="font-semibold">{mapping.provisioningStatus}</span>
          </p>
        ) : (
          <p className="text-sm text-[var(--text-secondary)]">
            No property attached yet.
          </p>
        )}

        <div className="grid md:grid-cols-2 gap-4">
          <Input
            label="Channex Property ID"
            value={propertyId}
            onChange={(e) => setPropertyId(e.target.value)}
            placeholder="UUID from Channex"
            disabled={!actionable || Boolean(mapping?.channexPropertyId)}
          />
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium text-[var(--text-primary)]">
              Environment
            </span>
            <select
              className="w-full min-h-12 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] px-3"
              value={environment}
              onChange={(e) => setEnvironment(e.target.value)}
              disabled={!actionable || Boolean(mapping?.channexPropertyId)}
            >
              <option value="staging">staging</option>
              <option value="production">production</option>
            </select>
          </label>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={notifyOwner}
            onChange={(e) => setNotifyOwner(e.target.checked)}
          />
          Email hotel owner after attach
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={otaReady}
            onChange={(e) => setOtaReady(e.target.checked)}
          />
          OTA readiness checklist completed
        </label>
        <Input
          label="OTA readiness notes (optional)"
          value={otaNotes}
          onChange={(e) => setOtaNotes(e.target.value)}
        />

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={
              !actionable ||
              attachMutation.isPending ||
              !propertyId.trim() ||
              Boolean(mapping?.channexPropertyId)
            }
            onClick={() => attachMutation.mutate()}
          >
            {attachMutation.isPending ? (
              <Loader2 className="animate-spin" size={16} />
            ) : (
              <CheckCircle2 size={16} />
            )}
            Attach property
          </Button>
        </div>
      </section>

      <section className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg text-[var(--brand-navy)]">
            Provisioning status
          </h2>
          <Button
            type="button"
            variant="secondary"
            disabled={!actionable || statusMutation.isPending || !mapping}
            onClick={() => statusMutation.mutate()}
          >
            {statusMutation.isPending ? (
              <Loader2 className="animate-spin" size={16} />
            ) : (
              <RefreshCw size={16} />
            )}
            Update status
          </Button>
        </div>
        <select
          className="min-h-12 w-full max-w-md rounded-[14px] border border-[var(--border)] bg-[var(--surface)] px-3"
          value={statusValue}
          onChange={(e) => setStatusDraft(e.target.value)}
          disabled={!mapping}
        >
          {PROVISIONING_STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <div className="grid sm:grid-cols-2 gap-3 text-sm">
          <div className="rounded-[14px] bg-[var(--surface-muted)] p-3">
            <p className="text-xs text-[var(--text-secondary)]">Owner approved</p>
            <p className="font-semibold">
              {mapping?.ownerApprovedAt
                ? new Date(mapping.ownerApprovedAt).toLocaleString()
                : "No"}
            </p>
          </div>
          <div className="rounded-[14px] bg-[var(--surface-muted)] p-3">
            <p className="text-xs text-[var(--text-secondary)]">Sync</p>
            <p className="font-semibold">
              {mapping?.syncEnabled ? "Enabled" : "Off"} ·{" "}
              {mapping?.isActive ? "Active" : "Inactive"}
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <h2 className="font-display text-lg text-[var(--brand-navy)]">
          Channex catalog (read-only)
        </h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Room types and rate plans are loaded for reference. This phase does
          not create Demo Family / Demo Rate Plan defaults.
        </p>
        {catalogQuery.isFetching ? (
          <p className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            <Loader2 className="animate-spin" size={16} /> Loading catalog…
          </p>
        ) : null}
        {catalogQuery.error ? (
          <p className="text-sm text-rose-700">
            {catalogQuery.error?.response?.data?.message ||
              "Unable to load catalog"}
          </p>
        ) : null}
        {catalogQuery.data?.data ? (
          <div className="grid md:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="font-semibold mb-2">
                Property: {catalogQuery.data.data.property?.title || "—"}
              </p>
              <p className="text-[var(--text-secondary)] break-all mb-3">
                {catalogQuery.data.data.property?.id}
              </p>
              <p className="font-semibold mb-1">Room types</p>
              <ul className="space-y-1">
                {(catalogQuery.data.data.roomTypes || []).map((r) => (
                  <li key={r.id}>
                    {r.title || r.id}{" "}
                    <span className="text-[var(--text-secondary)]">
                      ({String(r.id).slice(0, 8)}…)
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="font-semibold mb-1">Rate plans</p>
              <ul className="space-y-1">
                {(catalogQuery.data.data.ratePlans || []).map((r) => (
                  <li key={r.id}>
                    {r.title || r.id}{" "}
                    <span className="text-[var(--text-secondary)]">
                      ({String(r.id).slice(0, 8)}…)
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <p className="text-sm text-[var(--text-secondary)]">
            Attach a property to load the catalog.
          </p>
        )}
      </section>

      <section className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
        <h2 className="font-display text-lg text-[var(--brand-navy)]">
          Transserve room inventory
        </h2>
        <ul className="text-sm space-y-1">
          {(detailQuery.data?.data?.roomCategories || []).map((row) => (
            <li key={row.category}>
              {row.category}: {row.count} rooms
              {row.avgPrice != null ? ` · avg ₹${row.avgPrice}` : ""}
            </li>
          ))}
          {(detailQuery.data?.data?.roomCategories || []).length === 0 ? (
            <li className="text-[var(--text-secondary)]">No rooms yet.</li>
          ) : null}
        </ul>
      </section>
    </div>
  );
}

export default function ChannelManagerAdminPage() {
  const { hotelId } = useParams();
  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto">
      {hotelId ? <HotelProvisioningDetail /> : <EligibleHotelsList />}
    </div>
  );
}
