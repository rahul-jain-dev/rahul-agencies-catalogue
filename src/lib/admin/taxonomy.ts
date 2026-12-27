export const taxonomy = {
  brands: { singular: "brand", title: "Brands", href: "/admin/brands", usage: "get_brand_usage", reassign: "reassign_brand" },
  categories: { singular: "category", title: "Categories", href: "/admin/categories", usage: "get_category_usage", reassign: "reassign_category" },
} as const;

export type TaxonomyKind = keyof typeof taxonomy;
export type TaxonomyOption = { id: string; name: string };
export type TaxonomyRow = TaxonomyOption & {
  product_count: number;
  catalogue_count?: number;
  offer_count?: number;
};

export const TAXONOMY_NAME_LIMIT = 160;

export type TaxonomyMutationState = {
  option?: TaxonomyOption;
  message?: string;
  success?: boolean;
  field?: "name" | "target";
  name?: string;
};

export type TargetResults = { options: TaxonomyOption[]; more: boolean } | null;
