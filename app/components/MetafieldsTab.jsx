
import { useState, useEffect, useRef } from "react";

export default function MetafieldsTab({ productId, fetchFetcher, state = {}, dispatch, errors = {} }) {
  const metafields          = state.metafields             ?? [];
  const deletedIndices      = state.deletedMetafieldIndices ?? new Set();
  const metafieldsLoaded    = state.metafieldsLoaded        ?? false;

  const hasFetched = useRef(false);

  useEffect(() => {
    if (!hasFetched.current && productId && !metafieldsLoaded) {
      hasFetched.current = true;
      fetchFetcher.submit(
        { _tab: "metafields-fetch", productId },
        { method: "POST" }
      );
    }
  }, [productId, fetchFetcher, metafieldsLoaded]);

  useEffect(() => {
    if (
      fetchFetcher.data &&
      fetchFetcher.data._tab === "metafields-fetch" &&
      fetchFetcher.data.ok &&
      !metafieldsLoaded
    ) {
      dispatch({
        type: "SET_METAFIELDS_LOADED",
        metafields: fetchFetcher.data.metafields || [],
      });
    }
  }, [fetchFetcher.data, metafieldsLoaded, dispatch]);

  const handleFieldChange = (index, field, value) => {
    dispatch({ type: "SET_METAFIELD_FIELD", index, field, value });
  };

  const handleAddNew = () => {
    dispatch({ type: "ADD_METAFIELD_ROW" });
  };

  const handleDeleteRow = (index) => {
    dispatch({ type: "DELETE_METAFIELD_INDEX", index });
  };
  const isLoading  = fetchFetcher.state !== "idle";
  const fetchResult =
    fetchFetcher.data?._tab === "metafields-fetch" ? fetchFetcher.data : null;

  const activeRows = metafields
    .map((r, i) => ({ ...r, originalIndex: i }))
    .filter((r) => !deletedIndices.has(r.originalIndex));

  return (
    <div>
      <div style={styles.subHeader}>
        <div>
          <h2 style={styles.tabTitle}>Product Metafields</h2>
         
        </div>
        <button
          onClick={handleAddNew}
          disabled={isLoading}
          style={styles.btnSecondary}
        >
          + Add Metafield
        </button>
      </div>

           {isLoading && (
        <div style={styles.bannerInfo}>Loading metafields from Shopify…</div>
      )}
      {fetchResult?.ok === false && (
        <div style={styles.bannerError}>
          Error fetching metafields: {fetchResult.error}
        </div>
      )}

      {!isLoading && (
        <div style={styles.tableContainer}>
          <table style={styles.table}>
            <thead>
              <tr style={styles.thRow}>
                <th style={styles.th}>Namespace</th>
                <th style={styles.th}>Key</th>
                <th style={styles.th}>Type</th>
                <th style={styles.th}>Value</th>
                <th style={{ ...styles.th, width: "80px" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {activeRows.map((row) => {
                const idx    = row.originalIndex;
                const rowErr = errors[idx] || {};

                return (
                  <tr
                    key={row.id || `new-mf-${idx}`}
                    style={idx % 2 === 0 ? styles.trEven : styles.trOdd}
                  >
                    <td style={styles.td}>
                      <input
                        type="text"
                        value={row.namespace}
                        onChange={(e) => handleFieldChange(idx, "namespace", e.target.value)}
                        placeholder="e.g. custom"
                        style={{ ...styles.tableInput, ...(rowErr.namespace ? styles.inputError : {}) }}
                      />
                      {rowErr.namespace && <div style={styles.errorText}>{rowErr.namespace}</div>}
                    </td>

                    <td style={styles.td}>
                      <input
                        type="text"
                        value={row.key}
                        onChange={(e) => handleFieldChange(idx, "key", e.target.value)}
                        placeholder="e.g. material"
                        style={{ ...styles.tableInput, ...(rowErr.key ? styles.inputError : {}) }}
                      />
                      {rowErr.key && <div style={styles.errorText}>{rowErr.key}</div>}
                    </td>

                    <td style={styles.td}>
                      <select
                        value={row.type}
                        onChange={(e) => handleFieldChange(idx, "type", e.target.value)}
                        style={styles.tableSelect}
                      >
                        <option value="single_line_text_field">single_line_text_field</option>
                        <option value="integer">integer</option>
                        <option value="boolean">boolean</option>
                        <option value="json">json</option>
                      </select>
                    </td>

                    <td style={styles.td}>
                      <input
                        type="text"
                        value={row.value}
                        onChange={(e) => handleFieldChange(idx, "value", e.target.value)}
                        placeholder={
                          row.type === "json"
                            ? 'e.g. {"color":"red"}'
                            : row.type === "boolean"
                            ? "true / false"
                            : "value"
                        }
                        style={{ ...styles.tableInput, ...(rowErr.value ? styles.inputError : {}) }}
                      />
                      {rowErr.value && <div style={styles.errorText}>{rowErr.value}</div>}
                    </td>

                    <td style={styles.td}>
                      <button
                        onClick={() => handleDeleteRow(idx)}
                        style={styles.btnDelete}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })}

              {activeRows.length === 0 && (
                <tr>
                  <td colSpan="5" style={styles.tdEmpty}>
                    No metafields defined yet. Click &quot;+ Add Metafield&quot; to create one.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const styles = {
  subHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "20px",
    paddingBottom: "10px",
    borderBottom: "1px solid #e1e3e5",
  },
  tabTitle: { fontSize: "18px", fontWeight: "600", color: "#202223", margin: "0 0 4px 0" },
  tabSub:   { fontSize: "13px", color: "#6d7175", margin: "0" },
  btnSecondary: {
    backgroundColor: "#ffffff", color: "#202223", border: "1px solid #babfc3",
    borderRadius: "4px", padding: "8px 16px", fontSize: "13px",
    fontWeight: "500", cursor: "pointer", transition: "background-color 0.2s",
  },
  bannerInfo: {
    backgroundColor: "#f0f4f9", color: "#475467", border: "1px solid #d0d5dd",
    padding: "10px 14px", borderRadius: "4px", fontSize: "13px", marginBottom: "16px",
  },
  bannerError: {
    backgroundColor: "#fff4f4", color: "#d72c0d", border: "1px solid #f9bfbf",
    padding: "10px 14px", borderRadius: "4px", fontSize: "13px", marginBottom: "16px",
  },
  tableContainer: {
    border: "1px solid #e1e3e5", borderRadius: "8px",
    overflow: "hidden", backgroundColor: "#ffffff",
  },
  table:  { width: "100%", borderCollapse: "collapse", textAlign: "left" },
  thRow:  { backgroundColor: "#f9fafb", borderBottom: "1px solid #e1e3e5" },
  th:     { padding: "12px 16px", fontSize: "12px", fontWeight: "600", color: "#6d7175" },
  td:     { padding: "12px 16px", fontSize: "13px", borderBottom: "1px solid #e1e3e5", verticalAlign: "middle" },
  tdEmpty:{ padding: "24px", fontSize: "13px", color: "#8c9196", textAlign: "center" },
  trEven: { backgroundColor: "#ffffff" },
  trOdd:  { backgroundColor: "#fcfcfd" },
  tableInput: {
    padding: "6px 10px", fontSize: "13px", border: "1px solid #babfc3",
    borderRadius: "4px", width: "100%", boxSizing: "border-box", outline: "none",
  },
  tableSelect: {
    padding: "6px 10px", fontSize: "13px", border: "1px solid #babfc3",
    borderRadius: "4px", width: "100%", outline: "none", backgroundColor: "#ffffff",
  },
  btnDelete: {
    backgroundColor: "#fff5f5", color: "#d72c0d", border: "1px solid #f9bfbf",
    borderRadius: "4px", padding: "6px 12px", fontSize: "12px",
    fontWeight: "500", cursor: "pointer", transition: "background-color 0.2s",
  },
  errorText:  { fontSize: "11px", color: "#d72c0d", marginTop: "4px" },
  inputError: { borderColor: "#d72c0d", backgroundColor: "#fff8f8" },
};
