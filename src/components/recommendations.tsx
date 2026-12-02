import { ContentImage } from "@/components/ui/content-image";
import { serverSupabase } from "@/lib/supabase/server";
import { nearbyDestinations } from "@/lib/repositories/nearby-destinations";
export async function Recommendations({ placeId }: { placeId: string }) {
  const db = await serverSupabase();
  const cards = await nearbyDestinations(db, placeId);
  if (!cards.length) return null;
  return (
    <section className="p2-recommendations">
      <h2>Destinations nearby</h2>
      <div className="p2-recommendation-grid">
        {cards.map((place) => (
          <article className="p2-recommendation" key={place.id}>
            <a
              className="p2-recommendation__link"
              href={`/place/${place.slug}/`}
            >
              {place.image && (
                <ContentImage
                  sizes="96px"
                  src={place.image}
                  alt=""
                  loading="lazy"
                />
              )}
              <div>
                <span className="p2-eyebrow">{place.category}</span>
                <h3>{place.title}</h3>
                <span className="p2-recommendation-area">{place.area}</span>
                {place.excerpt && (
                  <p>{place.excerpt.replace(/<[^>]*>/g, "")}</p>
                )}
                <span className="p2-recommendation-explore">
                  View destination ↗
                </span>
              </div>
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}
