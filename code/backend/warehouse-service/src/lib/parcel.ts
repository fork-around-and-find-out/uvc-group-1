// DHL needs a weight and dimensions, but nobody measures the parcels. So a product counts for 250 g, packaging included
// (Hong Kong books its shipments the same way). Up to 40 products go in a standard box, more on a standard pallet
const GRAMS_PER_PRODUCT = 250;
const PRODUCTS_PER_BOX = 40;
const BOX = { heightMillimeters: 400, widthMillimeters: 600, depthMillimeters: 400 };
const PALLET = { heightMillimeters: 1000, widthMillimeters: 800, depthMillimeters: 1200 };

export function parcelFor(products: number) {
  const size = products <= PRODUCTS_PER_BOX ? BOX : PALLET;
  return { weightGrams: products * GRAMS_PER_PRODUCT, ...size };
}
