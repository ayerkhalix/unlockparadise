import { test } from "node:test";
import assert from "node:assert/strict";
import { asUser, database } from "./database.mjs";

test("new areas preserve their first camera, opt into categories and count every published destination", async (t) => {
  const db = await database();
  t.after(() => db.close());
  const { rows } = await db.query(`
    select slug, latitude::float as lat, longitude::float as lng
    from public.areas where visible and categories_opt_in and map_zoom = 13
      and default_latitude = latitude and default_longitude = longitude
    order by display_order
  `);
  assert.deepEqual(rows, [
    { slug: "busuanga", lat: 12.1332, lng: 119.9361 },
    { slug: "coron", lat: 11.9988, lng: 120.206 },
    { slug: "balabac", lat: 7.9866, lng: 117.0635 },
  ]);
  const counts = "select public.discovery_category_counts() as counts";
  await assert.rejects(
    () => asUser(db, "", counts, "aal1", "anon"),
    /permission denied/,
  );
  assert.deepEqual((await db.query(counts)).rows[0].counts.availability, {});
  await db.exec(`
    insert into public.areas(slug,name,visible) values ('new-area','New Area',false);
    update public.areas set latitude=10,longitude=118,map_zoom=11.5,visible=true where slug='new-area';
    update public.areas set latitude=11,longitude=119,map_zoom=12,default_zoom=12 where slug='new-area';
    insert into public.categories(slug,name) values ('coast','Coast');
    insert into public.places(slug,title,status)
      select 'destination-'||i,'Destination '||i,'publish' from generate_series(1,510) i;
    insert into public.places(slug,title,status)
      values ('hidden-place','Draft','draft'),('fixture','[TEST] Fixture','publish');
    insert into public.place_categories(place_id,category_id)
      select p.id,c.id from public.places p cross join public.categories c where c.slug='coast';
    insert into public.place_areas(place_id,area_id)
      select p.id,a.id from public.places p cross join public.areas a where a.slug in ('coron','new-area');
  `);
  assert.equal(
    (
      await db.query(`
    select categories_opt_in and default_latitude=10 and default_longitude=118
      and default_zoom=11.5 and map_zoom=12 as ok from public.areas where slug='new-area'
  `)
    ).rows[0].ok,
    true,
  );
  await assert.rejects(
    () => db.query("update public.areas set map_zoom=18 where slug='coron'"),
    /check constraint/,
  );
  assert.deepEqual((await db.query(counts)).rows[0].counts, {
    availability: { coron: { coast: 510 }, "new-area": { coast: 510 } },
    categoryCounts: { coast: 510 },
  });
});
