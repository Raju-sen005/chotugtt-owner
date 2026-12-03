/** Normalize Channex option rows from status/test/list endpoints. */
export const normalizeRemoteOptions = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows
    .map((row) => {
      if (!row || typeof row !== "object") return null;
      const id = row.id || row.attributes?.id || null;
      if (!id) return null;
      return {
        id: String(id),
        title:
          row.title ||
          row.attributes?.title ||
          row.attributes?.name ||
          String(id),
        roomTypeId:
          row.roomTypeId ||
          row.relationships?.room_type?.data?.id ||
          row.attributes?.room_type_id ||
          null,
      };
    })
    .filter(Boolean);
};
