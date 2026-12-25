import type { Metadata } from "next";
import { ArrowUpRight, Clock3, MapPin, Phone, Store } from "lucide-react";
import { EmptyState } from "@/components/storefront/feedback";
import { StoreLogo } from "@/components/storefront/store-shell";
import { getStoreSettings } from "@/lib/storefront/data";
import { mapsLink } from "@/lib/storefront/format";

export const metadata: Metadata = { title: "About Us" };

export default async function AboutPage() {
  const settings = await getStoreSettings();
  const directions = mapsLink(settings?.maps_url ?? null);
  const phone = settings?.phone?.trim();
  const dial = phone?.replace(/[\s().-]/g, "");
  const telephone = dial && /^\+?[0-9]{5,15}$/.test(dial) ? `tel:${dial}` : null;
  const about = settings?.about_description?.trim();
  const address = settings?.address?.trim();
  const hours = settings?.opening_hours?.trim();

  return (
    <>
      <div className="store-page-heading">
        <div><h1>About Us</h1></div>
        <span className="store-heading-icon" aria-hidden="true"><Store size={30} strokeWidth={1.5} /></span>
      </div>
      {settings ? <section className="store-about" aria-labelledby="store-identity">
        <div className="store-about-intro">
          <StoreLogo url={settings.logo_url} /><h2 id="store-identity">{settings.store_name}</h2>
          {about && <p>{about}</p>}
        </div>
        {(address || directions || phone || hours) && <dl className="store-contact-list">
          {(address || directions) && <div>
            <MapPin size={21} aria-hidden="true" /><dt>Location</dt>
            <dd>{address && <address>{address}</address>}
              {directions && <a className="store-text-link" href={directions} target="_blank" rel="noopener noreferrer">Get directions <ArrowUpRight size={16} aria-hidden="true" /></a>}
            </dd>
          </div>}
          {phone && <div><Phone size={20} aria-hidden="true" /><dt>Phone</dt><dd>{telephone ? <a className="store-text-link" href={telephone}>{phone}</a> : phone}</dd></div>}
          {hours && <div><Clock3 size={21} aria-hidden="true" /><dt>Opening hours</dt><dd>{hours}</dd></div>}
        </dl>}
      </section> : <EmptyState title="Store details aren’t available yet" />}
    </>
  );
}
