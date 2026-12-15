// For the tests: the products as the webshop-service returns them, from its seed (code/backend/webshop-service/prisma/seed.ts).
// Nine blanks (size and colour of a teddy bear, mug, shirt or cushion) to personalise, and three ready-made designs.
import type { Product } from '#lib/sampleData.ts';

const blank = (sku: string, title: string, summary: string, priceCents: number): Product => ({ sku, title, summary, priceCents, customizable: true });
const readyMade = (sku: string, title: string, summary: string, priceCents: number): Product => ({ sku, title, summary, priceCents, customizable: false });

const mugSummary = 'A 330 ml ceramic mug printed with your own text, colours and image.';
const shirtSummary = 'A cotton shirt printed with your own text, colours and image.';
const cushionSummary = 'A soft cushion printed with your own text, colours and image.';

export const catalog: Product[] = [
	blank('01-S-P-00', 'Teddy bear · Small · Pink', 'A soft teddy bear in a shirt printed with your own text and colours.', 1500),
	blank('02-L-W-00', 'Mug · Large · White', mugSummary, 1800),
	blank('02-L-B-00', 'Mug · Large · Black', mugSummary, 1800),
	blank('03-M-W-00', 'Shirt · Medium · White', shirtSummary, 2200),
	blank('03-L-W-00', 'Shirt · Large · White', shirtSummary, 2200),
	blank('03-M-B-00', 'Shirt · Medium · Black', shirtSummary, 2200),
	blank('03-M-P-00', 'Shirt · Medium · Pink', shirtSummary, 2200),
	blank('06-M-W-00', 'Cushion · Medium · White', cushionSummary, 2500),
	blank('06-M-B-00', 'Cushion · Medium · Blue', cushionSummary, 2500),
	readyMade('01-S-P-01', '"Best Friends Forever" teddy bear', 'A pink teddy bear in a ready-made "Best Friends Forever" shirt.', 1700),
	readyMade('02-L-W-01', '"Best Boss" mug', 'A white 330 ml mug with a ready-made "Best Boss" print.', 1600),
	readyMade('03-M-B-01', '"Give Me Chocolate" shirt', 'A black shirt with a ready-made "Give Me Chocolate" print.', 2000)
];

// One product of the catalog, e.g. bySku('02-L-W-00') for the large white mug
export const bySku = (sku: string) => catalog.find((p) => p.sku === sku)!;
