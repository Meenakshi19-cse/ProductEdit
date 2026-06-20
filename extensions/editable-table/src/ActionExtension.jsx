import "@shopify/ui-extensions/preact";
import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import { APP_HANDLE } from "../../../app/routes/config.js";

export default async () => {
  render(<Extension />, document.body);
};

function Extension() {
  const { close, data } = shopify;

  const [productTitle, setProductTitle] = useState("");
  const [productHandle, setProductHandle] = useState("");
  const [loading, setLoading] = useState(true);

  // Fetch product details when the modal opens
  useEffect(() => {
    (async function getProductInfo() {
      const selectedProduct = data?.selected?.[0];

      if (!selectedProduct) {
        console.error("No product selected.");
        setLoading(false);
        return;
      }

      const getProductQuery = {
        query: `
          query Product($id: ID!) {
            product(id: $id) {
              title
              handle
            }
          }
        `,
        variables: {
          id: selectedProduct.id,
        },
      };

      try {
        const res = await fetch("shopify:admin/api/graphql.json", {
          method: "POST",
          body: JSON.stringify(getProductQuery),
        });

        if (!res.ok) {
          console.error("Network error.");
          setLoading(false);
          return;
        }

        const productData = await res.json();

        setProductTitle(productData?.data?.product?.title || "");
        setProductHandle(productData?.data?.product?.handle || "");
      } catch (error) {
        console.error("Error fetching product:", error);
      } finally {
        setLoading(false);
      }
    })();
  }, [data?.selected]);

  async function handleRedirect() {
    if (!productHandle) {
      console.error("Product handle not found.");
      return;
    }

    shopify.navigation.navigate(
      `apps/${APP_HANDLE}/app/products/${productHandle}/edit`
    );

    close();
  }

  return (
    <s-admin-action>
      <s-stack direction="block">
        <s-text type="strong">
          {loading
            ? "Loading product..."
            : `Current product: ${productTitle}`}
        </s-text>

        <s-text>
          Click below to open the editable table.
        </s-text>
      </s-stack>

      <s-button
        slot="primary-action"
        onClick={handleRedirect}
        disabled={loading || !productHandle}
      >
        Open Editable Table
      </s-button>

      <s-button
        slot="secondary-actions"
        onClick={() => close()}
      >
        Close
      </s-button>
    </s-admin-action>
  );
}