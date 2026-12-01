import { test } from "node:test";
import assert from "node:assert/strict";
import { database, asUser } from "./database.mjs";
const admin = "00000000-0000-4000-8000-000000000021",
  explorer = "00000000-0000-4000-8000-000000000022",
  editor = "00000000-0000-4000-8000-000000000023";
test("admin CRUD is transactional, MFA-protected, audited and safeguards deletion", async (t) => {
  const db = await database();
  t.after(() => db.close());
  await db.exec(
    `insert into auth.users(id) values('${admin}'),('${explorer}'),('${editor}');insert into public.user_roles(user_id,role) values('${admin}','admin'),('${editor}','editor');`,
  );
  const body = {
    title: "Synthetic Place",
    slug: "synthetic-place",
    status: "draft",
    vip_content: true,
    premium_content: false,
    listing_types: ["destination"],
    travel_minutes: 50,
    accessibility: ["Car"],
    assets: [],
    featured: false,
    feature_order: 0,
    description: "Description",
    journey_start: "City terminal",
    content: "",
    excerpt: "",
    latitude: 10,
    longitude: 118,
    weekday_crowd: "",
    weekend_crowd: "",
    area_ids: [],
    category_ids: [],
    cover_id: null,
    gallery: [],
  };
  const call = (pid, value) =>
    `select public.admin_save_place(${pid ? `'${pid}'` : "null"},'${JSON.stringify(value)}'::jsonb) as id`;
  await assert.rejects(() => asUser(db, explorer, call(null, body)));
  await assert.rejects(() => asUser(db, admin, call(null, body)));
  const id = (await asUser(db, admin, call(null, body), "aal2")).rows[0].id;
  assert.ok(id);
  assert.equal(
    (
      await db.query(
        `select journey_start from public.place_details where place_id='${id}'`,
      )
    ).rows[0].journey_start,
    "City terminal",
  );
  await assert.rejects(() =>
    asUser(
      db,
      admin,
      call(id, { ...body, journey_start: "", title: "Should roll back" }),
      "aal2",
    ),
  );
  assert.equal(
    (await db.query(`select title from public.places where id='${id}'`)).rows[0]
      .title,
    body.title,
  );
  assert.equal(
    (await asUser(db, explorer, "select * from public.places")).rows.length,
    0,
  );
  await asUser(
    db,
    admin,
    call(id, { ...body, status: "publish", slug: "synthetic-new" }),
    "aal2",
  );
  assert.equal(
    (await asUser(db, explorer, "select * from public.places")).rows.length,
    0,
  );
  // Publishing a premium Place preserves the member gate; authorized staff can see it.
  assert.equal(
    (await asUser(db, admin, "select * from public.places", "aal2")).rows
      .length,
    1,
  );
  assert.equal(
    (
      await db.query(
        "select * from public.place_redirects where slug='synthetic-place'",
      )
    ).rows.length,
    1,
  );
  await assert.rejects(() =>
    asUser(
      db,
      admin,
      `select public.admin_delete_place('${id}','synthetic-new')`,
      "aal2",
    ),
  );
  await asUser(
    db,
    admin,
    call(id, { ...body, status: "archived", slug: "synthetic-new" }),
    "aal2",
  );
  await asUser(
    db,
    admin,
    `select public.admin_delete_place('${id}','synthetic-new')`,
    "aal2",
  );
  assert.equal((await db.query("select * from public.places")).rows.length, 0);
  assert.ok(
    (
      await db.query(
        "select * from public.audit_logs where table_name='places'",
      )
    ).rows.length >= 4,
  );

  await t.test(
    "delete a duplicate draft only at the confirmed revision and keep linked drafts",
    async () => {
      const draft = (
        await asUser(
          db,
          admin,
          call(null, { ...body, slug: "duplicate-draft" }),
          "aal2",
        )
      ).rows[0].id;
      const revision = `(select updated_at from public.places where id='${draft}')`;
      const remove = (at = revision) =>
        `select public.admin_delete_place_at_revision('${draft}','duplicate-draft',${at})`;

      await assert.rejects(
        () => asUser(db, admin, remove(), "aal1"),
        (error) => error.code === "42501",
      );
      await assert.rejects(
        () =>
          asUser(
            db,
            admin,
            remove(`${revision} - interval '1 second'`),
            "aal2",
          ),
        (error) => error.code === "PT409",
      );
      await db.exec(`insert into public.member_places(user_id,place_id,saved_at)
      values ('${explorer}','${draft}',now())`);
      await assert.rejects(
        () => asUser(db, admin, remove(), "aal2"),
        (error) => error.code === "23503",
      );
      assert.equal(
        (
          await db.query(
            `select description from public.place_details where place_id='${draft}'`,
          )
        ).rows[0].description,
        body.description,
      );

      await db.exec(
        `delete from public.member_places where place_id='${draft}'`,
      );
      await asUser(db, admin, remove(), "aal2");
      assert.equal(
        (await db.query(`select 1 from public.places where id='${draft}'`)).rows
          .length,
        0,
      );
      assert.equal(
        (
          await db.query(
            `select 1 from public.place_details where place_id='${draft}'`,
          )
        ).rows.length,
        0,
      );
    },
  );

  await t.test(
    "a previously published listing must be archived first, and the quick action preserves its content",
    async () => {
      const slug = "previously-published";
      const published = (
        await asUser(
          db,
          admin,
          call(null, { ...body, slug, status: "publish" }),
          "aal2",
        )
      ).rows[0].id;
      const remove = `select public.admin_delete_place_at_revision('${published}','${slug}',
      (select updated_at from public.places where id='${published}'))`;
      await assert.rejects(
        () => asUser(db, admin, remove, "aal2"),
        (error) => error.code === "PT412",
      );
      await asUser(db, admin, call(published, { ...body, slug }), "aal2");
      await assert.rejects(
        () => asUser(db, admin, remove, "aal2"),
        (error) => error.code === "PT412",
      );
      const revision = `(select updated_at from public.places where id='${published}')`;
      const archive = (at = revision) =>
        `select public.admin_archive_place('${published}',${at})`;
      await assert.rejects(
        () => asUser(db, explorer, archive("now()"), "aal2"),
        (error) => error.code === "42501",
      );
      await assert.rejects(
        () => asUser(db, editor, archive("now()"), "aal1"),
        (error) => error.code === "42501",
      );
      await assert.rejects(
        () =>
          asUser(
            db,
            editor,
            archive(`${revision} - interval '1 second'`),
            "aal2",
          ),
        (error) => error.code === "PT409",
      );
      const contents = () =>
        db.query(
          `select to_jsonb(d) as details, p.published_at from public.places p
         join public.place_details d on d.place_id=p.id where p.id='${published}'`,
        );
      const before = (await contents()).rows;
      assert.equal(before.length, 1);
      await asUser(db, editor, archive(), "aal2");
      assert.deepEqual((await contents()).rows, before);
      await assert.rejects(
        () => asUser(db, editor, remove, "aal2"),
        (error) => error.code === "42501",
      );
      await asUser(db, admin, remove, "aal2");
      assert.equal(
        (await db.query(`select 1 from public.places where id='${published}'`))
          .rows.length,
        0,
      );
    },
  );
});
