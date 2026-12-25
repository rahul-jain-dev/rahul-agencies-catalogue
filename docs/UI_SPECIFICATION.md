# UI specification — customer storefront and admin CMS

Use the warm cream, terracotta and teal design direction for the four public routes and the admin sign-in screen. Apply it through the existing Next.js components and live store settings, products, catalogues and offers.

## Design system

| Role | Value |
| --- | --- |
| Cream canvas | `#FFF8F0` |
| White card and control surface | `#FFFFFF` |
| Warm media and contact-detail surface | `#F8F0E8` |
| Warm card border and stronger field border | `#EAD8CA` and `#A78B7A` |
| Primary terracotta, hover and tint | `#781F00`, `#601900` and `#F8E9DC` |
| Teal accent and tint | `#006A63` and `#E5F3EF` |
| Main, secondary and muted text | `#2D211C`, `#604E44` and `#725E53` |
| Out-of-stock text and tint | `#9F1239` and `#FFF1F2` |

- Use Plus Jakarta Sans for headings and wordmarks and Instrument Sans for UI and body text. Serve the OFL font files locally with `font-display: swap` and system fallbacks. Use tabular numerals for prices and counts.
- Use 16px card radii, 9px control radii, pill filters and subtle 1px borders. Use terracotta for primary actions, page titles and selling prices. Use teal for secondary links, focus rings, savings and positive indicators. Use Lucide icons, keep touch targets near 44px and honor reduced motion. Preserve keyboard navigation, focus handling, dialog dismissal and live feedback.
- Read the store name and logo from store settings for the public header, footer, About Us and admin sign-in. Use the neutral logo placeholder when no logo is configured.

## Storefront

- Use a shared 1280px container with 16/24/32px responsive gutters, a sticky white header and warm page title panels. Show Catalog, Company Catalogues, Offers and About Us as active-state tabs. At 850px and above, place the store identity, tabs and Search catalog shortcut on one row. Below that, place the scrollable tabs below the wordmark. The footer shows the current store identity.
- Catalog shows real product, brand and category counts where available. Active banner offers appear above browsing controls and scroll horizontally on smaller screens. Hide the banner when it has no offers.
- At 1024px and above, place product search and searchable brand and category controls in a 224px white sidebar. Stack the controls above the results at narrower widths. Keep category quick filters in a horizontal strip above the results. Preserve the 300ms database-backed search, URL filters, reset, result counts and 24-item Load More batches.
- Display products in two, three and four columns at mobile, tablet and desktop widths. Use white cards with inset 4:3 media, brand and category, a two-line title, an INR price, readable stock status and a detail affordance. Show a struck-through MRP, savings and a teal discount badge only for a genuine discount. Use uploaded media when available and a neutral icon otherwise. Keep product details read-only in a centered dialog on larger screens or a bottom sheet on mobile.
- Company Catalogues and Offers use matching white document cards in one, two or three columns with optional 16:10 media. Catalogues keep live search and brand filters, previews, supported downloads and links to browse a brand’s products. Offers keep active-date visibility, poster zoom, dates and the empty state.
- About Us presents the store identity and description alongside a warm contact panel, stacked on smaller screens. Render the phone, opening hours, address and directions link when configured.

## Admin
- Login uses a centered white card up to 384px wide on the cream canvas. The warm header shows the dynamic BrandMark. The form has labeled email and password fields, inline feedback, a terracotta Sign in button and a teal View storefront link. Authenticated shell desktop sidebar or compact rail, mobile accessible drawer or scrollable simple navigation: Overview, Products, Company Catalogues, Offers, Categories, Brands, Store Settings; View Storefront and Sign Out. Real count dashboard (products, stock, active offers, categories/brands/catalogues) only; no charts unless real useful data exists.
- Products: prioritize add form at top, approximately 44px phone controls and tap targets (`h-11`), image preview dashed frame responsive, separate Upload Image and Take Photo, compression spinner and before/after KB, remove/replace; name, shared searchable brand/category combobox with inline create and keyboard support, MRP & selling fields decimal, live discount; stock switch; save/cancel. Error inline, disabled during pending, explicit success only after save. On mobile controls stack cleanly. Management list with thumbnails/title/brand/category/price/stock in rows or stacked mobile cards, edit/delete confirmation, quick stock toggle, search and 24 items/page, pagination counts; no full dataset in browser.
- Categories/brands management: search, add, rename, usage counts, safe delete for unused only, explicit reassignment flow and confirmation; shared dropdowns update after mutations. No destructive cascading deletes.
- Catalogue form: brand combobox, title, description, source tabs upload vs external link; PDF size hint, image compression, cover upload, active toggle, preview; management list with filters, statuses, edit/delete. Offers: brand optional, title, description, badge, poster uploader with camera, date/time optional, active/banner switches, status label derived from schedule, list with preview/edit/delete. Both follow same mobile-friendly form/list hierarchy.
- Store Settings: edit store name, business description, phone, address, Google Maps link, hours and website title/description. Blank optional fields clear their public values. Show pending, validation and save feedback. Preview the public site from the authenticated nav. Logo upload and media handling enter scope with the R2 phase.
- Shared patterns: button and field height ~44px (`h-11`) where practical, keyboard accessible comboboxes and dialogs, non-blocking toasts for outcomes, inline explicit error and recovery, safe confirmation before deletes, server states and real facts only.
