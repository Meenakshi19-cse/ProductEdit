import { useState } from "react";

export default function VariantsTab({ state = {}, dispatch, images = [], errors = {} }) {
  const variants   = state.variants   ?? [];
  const optionName = state.optionName ?? "Option";

  const handleOptionNameChange = (value) => {
    dispatch({ type: "SET_OPTION_NAME", value });
  };

  const handleVariantChange = (index, field, value) => {
    dispatch({ type: "SET_VARIANT_FIELD", index, field, value });
  };

  if (variants.length === 0) {
    return (
      <div>
        <div style={styles.subHeader}>
          <div>
            <h2 style={styles.tabTitle}>Product Variants</h2>
            <p style={styles.tabSub}>No variants found for this product.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div style={styles.subHeader}>
        <div>
          <h2 style={styles.tabTitle}>Product Variants</h2>
        </div>
      </div>

      <div style={styles.formGroup}>
        <label htmlFor="optionNameInput" style={styles.label}>
          Option Name:
        </label>
        <input
          id="optionNameInput"
          type="text"
          value={optionName}
          onChange={(e) => handleOptionNameChange(e.target.value)}
          placeholder="e.g. Size, Color"
          style={styles.inputSmall}
        />
      </div>

      <div style={styles.tableContainer}>
        <table style={styles.table}>
          <thead>
            <tr style={styles.thRow}>
              <th style={styles.th}>Variant ID</th>
              <th style={styles.th}>Option Value</th>
              <th style={styles.th}>Price</th>
              <th style={styles.th}>SKU</th>
              <th style={styles.th}>Weight</th>
              <th style={styles.th}>Variant Image</th>
            </tr>
          </thead>
          <tbody>
            {variants.map((v, index) => {
              const rowErr = errors[index] || {};
              return (
                <tr
                  key={v.id || `new-${index}`}
                  style={index % 2 === 0 ? styles.trEven : styles.trOdd}>
                                  <td style={styles.td}>
                    <div style={styles.gidText}>
                      {v.id ? v.id.split("/").pop() : "New"}
                    </div>
                    {v.imageUrl && (
                      <img src={v.imageUrl} alt={v.optionValue} style={styles.thumbnail} />
                    )}
                  </td>

                  <td style={styles.td}>
                    <input
                      type="text"
                      value={v.optionValue ?? ""}
                      onChange={(e) => handleVariantChange(index, "optionValue", e.target.value)}
                      placeholder="e.g. Small"
                      style={{ ...styles.tableInput, ...(rowErr.optionValue ? styles.inputError : {}) }}
                    />
                    {rowErr.optionValue && <div style={styles.errorText}>{rowErr.optionValue}</div>}
                  </td>

                  <td style={styles.td}>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={v.price ?? ""}
                      onChange={(e) => handleVariantChange(index, "price", e.target.value)}
                      placeholder="0.00"
                      style={{ ...styles.tableInput, ...(rowErr.price ? styles.inputError : {}) }}
                    />
                    {rowErr.price && <div style={styles.errorText}>{rowErr.price}</div>}
                  </td>

                  <td style={styles.td}>
                    <input
                      type="text"
                      value={v.sku ?? ""}
                      onChange={(e) => handleVariantChange(index, "sku", e.target.value)}
                      placeholder="e.g. SKU-M-RED"
                      style={{ ...styles.tableInput, ...(rowErr.sku ? styles.inputError : {}) }}
                    />
                    {rowErr.sku && <div style={styles.errorText}>{rowErr.sku}</div>}
                  </td>

              
                  <td style={styles.td}>
                    <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={v.weight ?? ""}
                        onChange={(e) => handleVariantChange(index, "weight", e.target.value)}
                        placeholder="0.0"
                        style={{ ...styles.tableInput, ...(rowErr.weight ? styles.inputError : {}) }}
                      />
                      <span style={styles.weightUnit}>
                        {v.weightUnit === "POUNDS" ? "lb" : "kg"}
                      </span>
                    </div>
                    {rowErr.weight && <div style={styles.errorText}>{rowErr.weight}</div>}
                  </td>

                  <td style={styles.td}>
                    <select
                      value={v.imageId ?? ""}
                      onChange={(e) => handleVariantChange(index, "imageId", e.target.value)}
                      style={styles.tableSelect}
                    >
                      <option value="">No Image</option>
                      {images.map((img) => (
                        <option key={img.id} value={img.id}>
                          {img.alt || `Image ${img.id.split("/").pop()}`}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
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
  formGroup: { display: "flex", alignItems: "center", gap: "12px", marginBottom: "20px" },
  label:     { fontSize: "13px", fontWeight: "500", color: "#202223" },
  inputSmall: {
    padding: "6px 12px", fontSize: "13px", border: "1px solid #babfc3",
    borderRadius: "4px", width: "200px", outline: "none",
  },
  helpText: { fontSize: "12px", color: "#6d7175" },
  tableContainer: {
    border: "1px solid #e1e3e5", borderRadius: "8px",
    overflow: "hidden", backgroundColor: "#ffffff",
  },
  table:  { width: "100%", borderCollapse: "collapse", textAlign: "left" },
  thRow:  { backgroundColor: "#f9fafb", borderBottom: "1px solid #e1e3e5" },
  th:     { padding: "12px 16px", fontSize: "12px", fontWeight: "600", color: "#6d7175" },
  td:     { padding: "12px 16px", fontSize: "13px", borderBottom: "1px solid #e1e3e5", verticalAlign: "middle" },
  trEven: { backgroundColor: "#ffffff" },
  trOdd:  { backgroundColor: "#fcfcfd" },
  gidText: { fontSize: "11px", color: "#8c9196", fontFamily: "monospace" },
  thumbnail: {
    width: "32px", height: "32px", borderRadius: "4px",
    objectFit: "cover", border: "1px solid #e1e3e5", marginTop: "4px", display: "block",
  },
  tableInput: {
    padding: "6px 10px", fontSize: "13px", border: "1px solid #babfc3",
    borderRadius: "4px", width: "100%", boxSizing: "border-box", outline: "none",
  },
  tableSelect: {
    padding: "6px 10px", fontSize: "13px", border: "1px solid #babfc3",
    borderRadius: "4px", width: "100%", outline: "none", backgroundColor: "#ffffff",
  },
  errorText:  { fontSize: "11px", color: "#d72c0d", marginTop: "4px" },
  inputError: { borderColor: "#d72c0d", backgroundColor: "#fff8f8" },
  weightUnit: { fontSize: "12px", color: "#6d7175", whiteSpace: "nowrap" },
};