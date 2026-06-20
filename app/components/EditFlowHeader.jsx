import React from "react";

export default function EditFlowHeader({
  title,
  isDirty,
  isSaving,
  onSave,
  onDiscard,
}) {
  return (
    <div style={styles.editHeader}>
      <div>
        <h2 style={styles.editHeaderTitle}>{title}</h2>
      </div>
      <div style={styles.editHeaderActions}>
        <button
          type="button"
          onClick={onSave}
          disabled={!isDirty || isSaving}
          style={{
            ...styles.btnPrimary,
            ...(!isDirty || isSaving ? styles.btnDisabled : {}),
          }}
        >
          {isSaving ? "Saving..." : "Save"}
        </button>
        <button
          type="button"
          onClick={onDiscard}
          disabled={!isDirty || isSaving}
          style={{
            ...styles.btnSecondary,
            ...(!isDirty || isSaving ? styles.btnDisabledSecondary : {}),
          }}
        >
          Discard
        </button>
      </div>
    </div>
  );
}

const styles = {
  editHeader: {
    position: "sticky",
    top: 0,
    zIndex: 10,
    backgroundColor: "#ffffff",
    border: "1px solid #e1e3e5",
    borderRadius: "8px",
    padding: "12px 16px",
    margin: "16px 24px 0",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  },
  editHeaderTitle: {
    fontSize: "16px",
    fontWeight: 700,
    margin: 0,
  },
  editHeaderActions: {
    display: "flex",
    gap: "10px",
    alignItems: "center",
  },
  btnPrimary: {
    backgroundColor: "#008060",
    color: "#ffffff",
    border: "none",
    borderRadius: "4px",
    padding: "8px 16px",
    fontSize: "13px",
    fontWeight: 600,
    cursor: "pointer",
  },
  btnSecondary: {
    backgroundColor: "#ffffff",
    color: "#202223",
    border: "1px solid #babfc3",
    borderRadius: "4px",
    padding: "8px 16px",
    fontSize: "13px",
    fontWeight: 600,
    cursor: "pointer",
  },
  btnDisabled: {
    backgroundColor: "#8d9096",
    cursor: "not-allowed",
  },
  btnDisabledSecondary: {
    backgroundColor: "#f0f1f2",
    color: "#6d7175",
    cursor: "not-allowed",
  },
};
