import { test } from "node:test";
import assert from "node:assert/strict";
import { asUser, database } from "./database.mjs";

test("area category configuration is scoped to the area and authorized content staff", async (t) => {
  const db = await database();
  t.after(() => db.close());
  const {
    rows: [fixture],
  } = await db.query(`
    with a as (
      insert into public.areas(slug, name) values ('demo-coast', 'Demo Coast') returning id
    ), h as (
      insert into public.areas(slug, name, visible) values ('unpublished', 'Unpublished', false) returning id
    ), c as (
      insert into public.categories(slug, name) values ('demo-reef', 'Demo Reef') returning id
    ), p as (
      insert into public.media(bucket, object_path, mime_type, byte_size, status)
      values ('destination-public','test/cover.webp','image/webp',1024,'ready') returning id
    ), s as (
      insert into public.media(bucket, object_path, mime_type, byte_size, status)
      values ('destination-private','test/private.webp','image/webp',1024,'ready') returning id
    )
    select a.id as area, h.id as other, c.id as category, p.id as photo, s.id as private_photo
    from a,h,c,p,s
  `);
  const editor = "00000000-0000-4000-8000-000000000029";
  const member = "00000000-0000-4000-8000-000000000030";
  await db.query("insert into auth.users(id) values ($1),($2)", [
    editor,
    member,
  ]);
  await db.query(
    "insert into public.user_roles(user_id,role) values ($1,'editor')",
    [editor],
  );
  const write = (area, photo, visible) => `
    insert into public.area_category_display(area_id,category_id,visible,media_id)
    values ('${area}','${fixture.category}',${visible},${photo ? `'${photo}'` : "null"})
    on conflict(area_id,category_id) do update set visible=excluded.visible, media_id=excluded.media_id
    returning visible, media_id`;
  await assert.rejects(() =>
    asUser(db, member, write(fixture.area, fixture.photo, true)),
  );
  await assert.rejects(() =>
    asUser(db, editor, write(fixture.area, fixture.photo, true)),
  );
  await assert.rejects(() =>
    asUser(
      db,
      editor,
      write(fixture.area, fixture.private_photo, true),
      "aal2",
    ),
  );
  await asUser(db, editor, write(fixture.area, fixture.photo, true), "aal2");
  await asUser(db, editor, write(fixture.other, null, false), "aal2");
  assert.deepEqual(
    (
      await asUser(
        db,
        "",
        "select area_id,visible,media_id from public.area_category_display",
        "aal1",
        "anon",
      )
    ).rows,
    [{ area_id: fixture.area, visible: true, media_id: fixture.photo }],
  );
  await assert.rejects(() =>
    asUser(
      db,
      editor,
      write(fixture.area, fixture.private_photo, false),
      "aal2",
    ),
  );
  assert.deepEqual(
    (await asUser(db, editor, write(fixture.area, null, false), "aal2")).rows,
    [{ visible: false, media_id: null }],
  );
  assert.equal(
    (
      await db.query(
        "select count(*)::int as count from public.categories where id=$1",
        [fixture.category],
      )
    ).rows[0].count,
    1,
  );
});
