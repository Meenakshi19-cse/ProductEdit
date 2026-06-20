import { useState, useEffect } from "react";
import { useLoaderData, useFetcher } from "react-router";
import { authenticate } from "../shopify.server";

import VariantsTab from "../components/VariantsTab";
import MetafieldsTab from "../components/MetafieldsTab";
import EditFlowHeader from "../components/EditFlowHeader";

export const loader = async ({ request, params }) => {
  if (!params.handle) {
    throw new Response("Handle is required to load the product", { status: 400, statusText: "Handle is required to load product" });
  }

  const { admin } = await authenticate.admin(request).catch(() => {
    throw new Response("Unauthorized session", { status: 401, statusText: "Unauthorized session" });
  });
  

  try {
    const response = await admin.graphql(
      `#graphql
      query GetProductByHandle($handle: String!) {
        productByHandle(handle: $handle) {
          id
          title
          handle
          options { id name }
          media(first: 30) {
            edges {
              node {
                ... on MediaImage {
                  id
                  alt
                  image { url }
                }
              }
            }
          }
          variants(first: 100) {
            edges {
              node {
                id
                price
                image { id url }
                selectedOptions { name value }
                inventoryItem {
                  id
                  sku
                  measurement {
                    weight { value unit }
                  }
                }
              }
            }
          }
        }
      }`,
      { variables: { handle: params.handle } }
    );
    const jsonResult = await response.json();

    
    const product = jsonResult?.data?.productByHandle;
  

    if (!product) {
      throw new Response("Product not found", { status: 404, statusText: "Product not found" });
    }

    const images = product.media.edges
      .filter((e) => e.node?.image)
      .map(({ node }) => ({
        id: node.id,           
        url: node.image.url,
        alt: node.alt || "",
      }));

    const urlToMediaId = {};
    images.forEach((img) => { urlToMediaId[img.url] = img.id; });

    const variants = product.variants.edges.map(({ node }) => ({
      id: node.id,
      optionValue: node.selectedOptions[0]?.value ?? "",
      price: node.price ?? "",
      sku: node.inventoryItem?.sku ?? "",
      weight: node.inventoryItem?.measurement?.weight?.value ?? "",
      weightUnit: node.inventoryItem?.measurement?.weight?.unit ?? "KILOGRAMS",
      imageId: node.image?.url ? (urlToMediaId[node.image.url] ?? "") : "",
      imageUrl: node.image?.url ?? "",
    }));

    return {
      productId: product.id,
      productTitle: product.title,
      optionName: product.options[0]?.name ?? "Option",
      optionId: product.options[0]?.id ?? "",
      variants,
      images,
    };
  } catch (error) {
    if (error instanceof Response) throw error;
    console.error("Loader error:", error);
    throw new Response("Product not found", { status: 404, statusText: "Product not found" });
  }
};

export const action = async ({ request, params }) => {

  if (!params.handle) {
    return { ok: false, error: "Handle is required to update product" };
  }

  const { admin } = await authenticate.admin(request).catch(() => ({
    ok: false, error: "Unauthorized session",
  }));

  const formData = await request.formData();
  const _tab = formData.get("_tab");

  if (_tab === "metafields-fetch") {
    const productId = formData.get("productId");
    if (!productId) return { _tab: "metafields-fetch", ok: false, error: "Unable to load metafield data right now.Please try again" };

    try {
      const metafieldQueryResponse = await admin.graphql(
        `#graphql
        query GetProductMetafields($id: ID!) {
          product(id: $id) {
            metafields(first: 50) {
              edges {
                node { id namespace key value type }
              }
            }
          }
        }`,
        { variables: { id: productId } }
      );

      const jsonResult = await metafieldQueryResponse.json();
      const metafields =
        jsonResult?.data?.product?.metafields?.edges?.map(({ node }) => ({
          id: node.id,
          namespace: node.namespace,
          key: node.key,
          value: node.value,
          type: node.type,
        })) ?? [];

      return { _tab: "metafields-fetch", ok: true, metafields };
    } catch (error) {
      console.error("Metafields lazy load error:", error);
      return { _tab: "metafields-fetch", ok: false, error: "Unable to load metafield data right now.Please try again" };
    }
  }

  if (_tab === "combined-save") {
    const productId           = formData.get("productId");
    const optionId            = formData.get("optionId") || "";
    const changedVariantsRaw  = formData.get("changedVariants");
    const allVariantsRaw      = formData.get("allVariants");
    const mfUpsertRaw         = formData.get("mfUpsert");
    const mfDeletesRaw        = formData.get("mfDeletes");

    let changedVariants = [], allVariants = [], mfUpsert = [], mfDeletes = [];
    try {
      changedVariants = JSON.parse(changedVariantsRaw);
      allVariants     = JSON.parse(allVariantsRaw);
      mfUpsert        = JSON.parse(mfUpsertRaw);
      mfDeletes       = JSON.parse(mfDeletesRaw);
    } catch {
      return { _tab: "combined-save", ok: false, error: "Invalid product payload" };
    }

    const skus = allVariants.map((v) => String(v.sku || "").trim()).filter(Boolean);
    const seenSkus = new Set();
    for (const sku of skus) {
      if (seenSkus.has(sku)) {
        return { _tab: "combined-save", ok: false, error: `SKU "${sku}" is already used by another variant.` };
      }
      seenSkus.add(sku);
    }

    for (const m of mfUpsert) {
      const { namespace: ns, key, value: val, type } = m;
      if (type === "integer" && !/^-?\d+$/.test(val)) {
        return { _tab: "combined-save", ok: false, error: `Metafield value for "${ns}.${key}" does not match type "integer".` };
      }
      if (type === "boolean") {
        const lv = String(val).toLowerCase();
        if (!["true", "false", "1", "0"].includes(lv)) {
          return { _tab: "combined-save", ok: false, error: `Metafield value for "${ns}.${key}" does not match type "boolean".` };
        }
      }
      if (type === "json") {
        try { JSON.parse(val); } catch {
          return { _tab: "combined-save", ok: false, error: `Metafield value for "${ns}.${key}" does not match type "json".` };
        }
      }
    }

    const noop = changedVariants.length === 0 && mfUpsert.length === 0 && mfDeletes.length === 0;
    if (noop) {
      return { _tab: "combined-save", ok: true, noop: true };
    }

    try {
      if (changedVariants.length > 0) {
        const variantsInput = changedVariants.map((v) => {
          const input = {
            id: v.id,
            price: String(v.price),
            inventoryItem: { sku: v.sku || "" },
          };

          if (optionId && v.optionValue) {
            input.optionValues = [{ optionId, name: v.optionValue }];
          }

          if (v.weight !== undefined && v.weight !== null && v.weight !== "") {
            input.inventoryItem.measurement = {
              weight: { value: parseFloat(v.weight), unit: v.weightUnit || "KILOGRAMS" },
            };
          }

          if (v.imageId && v.imageId.includes("MediaImage")) {
            input.mediaId = v.imageId;
          }

          return input;
        });

        const mutationResponse = await admin.graphql(
          `#graphql
          mutation BulkUpdateVariants($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
            productVariantsBulkUpdate(productId: $productId, variants: $variants) {
              productVariants { id price sku selectedOptions { name value } }
              userErrors { field message }
            }
          }`,
          { variables: { productId, variants: variantsInput } }
        );

        const jsonResult = await mutationResponse.json();
        if (jsonResult.errors) {
          console.error("GraphQL variants update errors:", jsonResult.errors);
          return { _tab: "combined-save", ok: false, error: jsonResult.errors.map((e) => e.message).join(", ") };
        }
        const userErrors = jsonResult?.data?.productVariantsBulkUpdate?.userErrors || [];

        if (userErrors.length > 0) {
          const skuError = userErrors.find((e) =>
            String(e?.message || "").toLowerCase().includes("sku")
          );
          if (skuError) {
            const match = String(skuError.message || "").match(/"([^"]+)"/);
            return { _tab: "combined-save", ok: false, error: `SKU "${match?.[1] || "unknown"}" is already used by another variant.` };
          }
          return { _tab: "combined-save", ok: false, error: userErrors.map((e) => e.message).join(", ") };
        }
      }

      if (mfUpsert.length > 0) {
        const metafieldsInput = mfUpsert.map((m) => ({
          ownerId: productId,
          namespace: m.namespace,
          key: m.key,
          value: m.value,
          type: m.type,
        }));

        const setResponse = await admin.graphql(
          `#graphql
          mutation SetMetafields($metafields: [MetafieldsSetInput!]!) {
            metafieldsSet(metafields: $metafields) {
              metafields { id namespace key }
              userErrors { field message }
            }
          }`,
          { variables: { metafields: metafieldsInput } }
        );

        const setResult = await setResponse.json();
        if (setResult.errors) {
          console.error("GraphQL metafields set errors:", setResult.errors);
          return { _tab: "combined-save", ok: false, error: setResult.errors.map((e) => e.message).join(", ") };
        }
        const setErrors = setResult?.data?.metafieldsSet?.userErrors || [];
        if (setErrors.length > 0) {
          return { _tab: "combined-save", ok: false, error: setErrors.map((e) => e.message).join(", ") };
        }
      }

    
      if (mfDeletes.length > 0) {
        const deleteResponse = await admin.graphql(
          `#graphql
          mutation metafieldsDelete($metafields: [MetafieldIdentifierInput!]!) {
            metafieldsDelete(metafields: $metafields) {
              deletedMetafields { key namespace ownerId }
              userErrors { field message }
            }
          }`,
          { variables: { metafields: mfDeletes } }
        );

        const delResult = await deleteResponse.json();
        if (delResult.errors) {
          console.error("GraphQL metafields delete errors:", delResult.errors);
          return { _tab: "combined-save", ok: false, error: delResult.errors.map((e) => e.message).join(", ") };
        }
        const delErrors = delResult?.data?.metafieldsDelete?.userErrors || [];
        if (delErrors.length > 0) {
          return { _tab: "combined-save", ok: false, error: delErrors.map((e) => e.message).join(", ") };
        }
      }

      return { _tab: "combined-save", ok: true, noop: false };
    } catch (error) {
      console.error("Combined save error:", error);
      return { _tab: "combined-save", ok: false, error: "Unable to update product right now.Please Try Again" };
    }
  }

  return { ok: false, error: "Unsupported tab" };
};

 
export default function ProductEditPage() {
  const loaderData = useLoaderData();

  const [optionName, setOptionName] = useState(loaderData.optionName);
  const [variants, setVariants] = useState(loaderData.variants);
  const [metafields, setMetafields] = useState([]);
  const [metafieldsLoaded, setMetafieldsLoaded] = useState(false);
  const [deletedMetafieldIndices, setDeletedMetafieldIndices] = useState([]);

  const [originalOptionName, setOriginalOptionName] = useState(loaderData.optionName);
  const [originalVariants, setOriginalVariants] = useState(loaderData.variants);
  const [originalMetafields, setOriginalMetafields] = useState([]);

  const [activeTab, setActiveTab]           = useState("variants");
  const [metafieldsOpened, setMetafieldsOpened] = useState(false);

  const metafetchFetcher = useFetcher(); 
  const saveFetcher      = useFetcher();
  const [localError, setLocalError] = useState(null);
  const [variantErrors, setVariantErrors] = useState({});
  const [metafieldErrors, setMetafieldErrors] = useState({});

  const [serverError, setServerError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);

  const isDirty = (() => {
    if (optionName !== originalOptionName) return true;
    const currentVariantsString = JSON.stringify(variants.map(v => ({
      price: v.price,
      sku: v.sku,
      weight: v.weight,
      weightUnit: v.weightUnit,
      imageId: v.imageId,
      optionValue: v.optionValue,
    })
    )
    );
    const originalVariantsString = JSON.stringify(originalVariants.map(v => ({
      price: v.price,
      sku: v.sku,
      weight: v.weight,
      weightUnit: v.weightUnit,
      imageId: v.imageId,
      optionValue: v.optionValue,
    })));
    if (currentVariantsString !== originalVariantsString) return true;

    if (metafieldsLoaded) {
      const activeMetafields = metafields.filter((_, idx) => !deletedMetafieldIndices.includes(idx));
      const currentMetafieldsString = JSON.stringify(activeMetafields.map(m => ({
        namespace: m.namespace,
        key: m.key,
        value: m.value,
        type: m.type,
      })));
      const originalMetafieldsString = JSON.stringify(originalMetafields.map(m => ({
        namespace: m.namespace,
        key: m.key,
        value: m.value,
        type: m.type,
      })));
      if (currentMetafieldsString !== originalMetafieldsString) return true;
    }

    return false;
  })();

  const isSaving = saveFetcher.state !== "idle";
  const saveResult =
    saveFetcher.data && saveFetcher.data._tab === "combined-save"
      ? saveFetcher.data
      : null;

  useEffect(() => {
    if (saveResult?.ok === true) {
      setSuccessMessage(saveResult.noop ? "No changes detected — zero mutations fired to Shopify." : "✓ All changes saved to Shopify successfully.");
      setServerError(null);
      setOriginalOptionName(optionName);
      setOriginalVariants(variants);
      setOriginalMetafields(metafieldsLoaded ? metafields : []);
      setDeletedMetafieldIndices([]);
    } else if (saveResult?.ok === false) {
      setServerError(saveResult.error);
      setSuccessMessage(null);
    }
  }, [saveResult, optionName, variants, metafieldsLoaded, metafields]);

  useEffect(() => {
    setLocalError(null);
    setServerError(null);
    setSuccessMessage(null);
    setVariantErrors({});
    setMetafieldErrors({});
  }, [variants, metafields, optionName, deletedMetafieldIndices]);

  
  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    if (tabId === "metafields") setMetafieldsOpened(true);
  };

  const handleDiscard = () => {
    setOptionName(originalOptionName);
    setVariants(originalVariants);
    setMetafields(metafieldsLoaded ? originalMetafields : []);
    setDeletedMetafieldIndices([]);
  };

  const validateVariants = () => {
    setLocalError(null);
    let isValid = true;
    const bannerErrors = [];

    if (!String(optionName || "").trim()) {
      bannerErrors.push("Option name is required.");
      isValid = false;
    }

    const errors = {};
    const skuSeen = new Set();
    for (let i = 0; i < variants.length; i++) {
      const v = variants[i];
      const rowErr = {};
      const rowNum = i + 1;

      const sku = String(v.sku ?? "").trim();
      if (sku) {
        if (skuSeen.has(sku)) {
          rowErr.sku = "Duplicate SKU";
          bannerErrors.push(`Variant ${rowNum}: SKU "${sku}" is already used.`);
        }
        skuSeen.add(sku);
      }

      const priceStr = String(v.price ?? "").trim();
      if (!priceStr) {
        rowErr.price = "Required";
        bannerErrors.push(`Variant ${rowNum}: Price is required.`);
      } else {
        const priceNum = Number(priceStr);
        if (Number.isNaN(priceNum) || priceNum <= 0) {
          rowErr.price = "Must be > 0";
          bannerErrors.push(`Variant ${rowNum}: Price must be a positive number.`);
        } else if (!/^\d+(\.\d{1,2})?$/.test(priceStr)) {
          rowErr.price = "Invalid format";
          bannerErrors.push(`Variant ${rowNum}: Invalid price format.`);
        }
      }

      const weightStr = String(v.weight ?? "").trim();
      if (weightStr) {
        const weightNum = Number(weightStr);
        if (Number.isNaN(weightNum) || weightNum <= 0) {
          rowErr.weight = "Must be > 0";
          bannerErrors.push(`Variant ${rowNum}: Weight must be a positive number.`);
        }
      }

      if (!String(v.optionValue ?? "").trim()) {
        rowErr.optionValue = "Required";
        bannerErrors.push(`Variant ${rowNum}: Option value is required.`);
      }

      if (Object.keys(rowErr).length > 0) {
        errors[i] = rowErr;
        isValid = false;
      }
    }

    setVariantErrors(errors);
    if (!isValid) {
      setLocalError(bannerErrors.join(" | "));
    }

    return isValid;
  };

  const validateMetafields = () => {
    const seenKeys = new Set();
    const errors = {};
    let isValid = true;
    const bannerErrors = [];
    
    let activeRowIndex = 0;
    for (let i = 0; i < metafields.length; i++) {
      if (deletedMetafieldIndices.includes(i)) continue;
      activeRowIndex++;

      const m = metafields[i];
      const ns = String(m.namespace ?? "").trim();
      const key = String(m.key ?? "").trim();
      const val = String(m.value ?? "").trim();
      const type = m.type;

      const rowErr = {};

      if (!ns || !/^[a-z0-9_-]+$/.test(ns)) {
        rowErr.namespace = "Invalid namespace";
        bannerErrors.push(`Metafield ${activeRowIndex}: Invalid namespace.`);
      }
      if (!key || !/^[a-z0-9_-]+$/.test(key)) {
        rowErr.key = "Invalid key";
        bannerErrors.push(`Metafield ${activeRowIndex}: Invalid key.`);
      }
      
      if (!rowErr.namespace && !rowErr.key) {
        const pair = `${ns}.${key}`;
        if (seenKeys.has(pair)) {
          rowErr.key = "Duplicate key";
          bannerErrors.push(`Metafield ${activeRowIndex}: Duplicate key "${pair}".`);
        } else {
          seenKeys.add(pair);
        }
      }

      if (!val) {
        rowErr.value = "Required";
        bannerErrors.push(`Metafield ${activeRowIndex}: Value is required.`);
      }

      if (type === "integer" && !/^-?\\d+$/.test(val)) {
        rowErr.value = "Must be an integer";
        bannerErrors.push(`Metafield ${activeRowIndex}: Value does not match type "integer".`);
      }
      if (type === "boolean") {
        const lv = String(val).toLowerCase();
        if (!['true','false','1','0'].includes(lv)) {
          rowErr.value = "Must be true/false";
          bannerErrors.push(`Metafield ${activeRowIndex}: Value does not match type "boolean".`);
        }
      }
      if (type === "json") {
        try { JSON.parse(val); } catch { 
          rowErr.value = "Invalid JSON"; 
          bannerErrors.push(`Metafield ${activeRowIndex}: Value does not match type "json".`);
        }
      }

      if (Object.keys(rowErr).length > 0) {
        errors[i] = rowErr;
        isValid = false;
      }
    }
    
    setMetafieldErrors(errors);
    if (!isValid && bannerErrors.length > 0) {
      setLocalError((prev) => prev ? prev + " | " + bannerErrors.join(" | ") : bannerErrors.join(" | "));
    }
    return isValid;
  };

  const handleSave = () => {
    const variantsOk = validateVariants();
    const metafieldsOk = metafieldsLoaded ? validateMetafields() : true;

    if (!variantsOk || !metafieldsOk) return;

    const changedVariants = [];
    const origVariantsById = new Map(originalVariants.map((v) => [v.id, v]));

    variants.forEach((v) => {
      const orig = origVariantsById.get(v.id);
      if (!orig) {
        changedVariants.push({ ...v, weightUnit: v.weightUnit || "KILOGRAMS", imageId: v.imageId || "", sku: v.sku || "" });
        return;
      }
      const changed =
        String(v.price)                         !== String(orig.price)                         ||
        String(v.sku ?? "")                      !== String(orig.sku ?? "")                      ||
        String(v.weight ?? "")                   !== String(orig.weight ?? "")                   ||
        String(v.imageId ?? "")                  !== String(orig.imageId ?? "")                  ||
        String(v.optionValue ?? "")              !== String(orig.optionValue ?? "")              ||
        String(v.weightUnit ?? "KILOGRAMS")      !== String(orig.weightUnit ?? "KILOGRAMS");

      if (changed) {
        changedVariants.push({ ...v, weightUnit: v.weightUnit || "KILOGRAMS", imageId: v.imageId || "", sku: v.sku || "" });
      }
    });

    const mfUpsert  = [];
    const mfDeletes = [];

    if (metafieldsLoaded) {
      const origMfById = new Map(originalMetafields.map((m) => [m.id, m]));

      metafields.forEach((m, index) => {
        if (deletedMetafieldIndices.includes(index)) return;
        const orig = m.id ? origMfById.get(m.id) : null;
        if (!orig) {
          mfUpsert.push(m); // new row
        } else {
          const changed =
            String(m.value)     !== String(orig.value)     ||
            String(m.type)      !== String(orig.type)      ||
            String(m.key)       !== String(orig.key)       ||
            String(m.namespace) !== String(orig.namespace);
          if (changed) mfUpsert.push(m);
        }
      });

      deletedMetafieldIndices.forEach((index) => {
        const row = metafields[index];
        if (row?.id) {
          mfDeletes.push({
            ownerId:   loaderData.productId,
            namespace: row.namespace,
            key:       row.key,
          });
        }
      });
    }

    saveFetcher.submit(
      {
        _tab:            "combined-save",
        productId:       loaderData.productId,
        optionId:        loaderData.optionId,
        changedVariants: JSON.stringify(changedVariants),
        allVariants:     JSON.stringify(variants),
        mfUpsert:        JSON.stringify(mfUpsert),
        mfDeletes:       JSON.stringify(mfDeletes),
      },
      { method: "POST" }
    );
  };

  const dispatch = (action) => {
    switch (action.type) {
      case "SET_OPTION_NAME":
        setOptionName(action.value);
        break;
      case "SET_VARIANT_FIELD":
        setVariants((prev) =>
          prev.map((v, idx) => (idx === action.index ? { ...v, [action.field]: action.value } : v))
        );
        break;
      case "SET_METAFIELDS_LOADED":
        setMetafields(action.metafields || []);
        setOriginalMetafields(action.metafields || []);
        setMetafieldsLoaded(true);
        setDeletedMetafieldIndices([]);
        break;
      case "SET_METAFIELD_FIELD":
        setMetafields((prev) =>
          prev.map((m, idx) => (idx === action.index ? { ...m, [action.field]: action.value } : m))
        );
        break;
      case "ADD_METAFIELD_ROW":
        setMetafields((prev) => [
          ...prev,
          {
            id: null,
            namespace: "custom",
            key: "",
            value: "",
            type: "single_line_text_field",
          },
        ]);
        break;
      case "DELETE_METAFIELD_INDEX":
        setDeletedMetafieldIndices((prev) => [...prev, action.index]);
        break;
      default:
        break;
    }
  };

  const state = {
    optionName,
    variants,
    metafields,
    metafieldsLoaded,
    deletedMetafieldIndices: new Set(deletedMetafieldIndices),
  };

  return (
    <div style={styles.page}>
      <EditFlowHeader
        title={loaderData.productTitle}
        isDirty={isDirty}
        isSaving={isSaving}
        onSave={handleSave}
        onDiscard={handleDiscard}
      />


      {successMessage && (
        <div style={successMessage.includes("No changes") ? styles.bannerInfo : styles.bannerSuccess}>
          {successMessage}
        </div>
      )}
      {serverError && !localError && (
        <div style={styles.bannerError}>Error: {serverError}</div>
      )}
      {localError && (
        <div style={styles.bannerError}>Error: {localError}</div>
      )}

      <div style={styles.tabContainer}>
        <button
          onClick={() => handleTabChange("variants")}
          style={{ ...styles.tabBtn, ...(activeTab === "variants" ? styles.tabBtnActive : styles.tabBtnIdle) }}
        >
          Variants
        </button>
        <button
          onClick={() => handleTabChange("metafields")}
          style={{ ...styles.tabBtn, ...(activeTab === "metafields" ? styles.tabBtnActive : styles.tabBtnIdle) }}
        >
          Metafields
        </button>
      </div>

      <div style={styles.panel}>
        {activeTab === "variants" && (
          <VariantsTab
            state={state}
            dispatch={dispatch}
            images={loaderData.images}
            errors={variantErrors}
          />
        )}

        {metafieldsOpened && activeTab === "metafields" && (
          <MetafieldsTab
            productId={loaderData.productId}
            fetchFetcher={metafetchFetcher}
            state={state}
            dispatch={dispatch}
            errors={metafieldErrors}
          />
        )}
      </div>
    </div>
  );
}

const styles = {
  page: {

    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    maxWidth: "1080px",
    margin: "0 auto",
    backgroundColor: "#fafbfb",
    color: "#202223",
  },
  bannerSuccess: {
    backgroundColor: "#e6f6f0", color: "#008060", border: "1px solid #a3e0c9",
    padding: "10px 24px", fontSize: "13px", margin: "16px 24px 0",
    borderRadius: "4px",
  },
  bannerInfo: {
    backgroundColor: "#f0f4f9", color: "#475467", border: "1px solid #d0d5dd",
    padding: "10px 24px", fontSize: "13px", margin: "16px 24px 0",
    borderRadius: "4px",
  },
  bannerError: {
    backgroundColor: "#fff4f4", color: "#d72c0d", border: "1px solid #f9bfbf",
    padding: "10px 24px", fontSize: "13px", margin: "16px 24px 0",
    borderRadius: "4px",
  },
  tabContainer: {
    display: "flex",
    gap: "8px",
    borderBottom: "1px solid #e1e3e5",
    margin: "20px 24px 0",
  },
  tabBtn: {
    padding: "10px 20px", fontSize: "14px", fontWeight: "600",
    border: "none", borderBottom: "3px solid transparent",
    background: "none", cursor: "pointer",
    transition: "color 0.2s, border-color 0.2s",
  },
  tabBtnActive: { color: "#008060", borderBottomColor: "#008060" },
  tabBtnIdle:   { color: "#6d7175" },
  panel: {

    backgroundColor: "#ffffff",
    border: "1px solid #e1e3e5",
    borderRadius: "8px",
    padding: "24px",
    margin: "20px 24px 24px",
    boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
  },
};