import { test } from "node:test";
import assert from "node:assert/strict";
import { asUser, database } from "./database.mjs";

const id = (value) =>
  `00000000-0000-4000-8000-${String(value).padStart(12, "0")}`;
const [
  owner,
  guest,
  admin,
  trip,
  day,
  beach,
  stop,
  phone,
  phone2,
  campaign,
  area,
] = Array.from({ length: 11 }, (_, index) => id(1401 + index));
const arg = (data) =>
  "'" + JSON.stringify(data).replaceAll("'", "''") + "'::jsonb";
const account = (db, user, action, payload) =>
  asUser(
    db,
    user,
    `select public.push_account('${action}',${arg(payload)}) settings`,
  );
const studio = (db, user, action, payload, aal = "aal2") =>
  asUser(
    db,
    user,
    `select public.push_admin('${action}',${arg(payload)}) result`,
    aal,
  );
const claim = async (db, time) =>
  (
    await asUser(
      db,
      null,
      `select * from public.push_claim(80,'${time}')`,
      "aal1",
      "service_role",
    )
  ).rows;
const draft = {
  id: campaign,
  kind: "promotion",
  audience: "all",
  title: "El Nido is calling",
  body: "Find your next beach stop.",
};

async function setup(t) {
  const db = await database();
  t.after(() => db.close());
  await db.exec(`
    insert into auth.users(id) values ('${owner}'),('${guest}'),('${admin}');
    insert into public.user_roles(user_id,role) values ('${admin}','admin');
    insert into public.entitlements(user_id,source,reason,starts_at) values ('${owner}','manual','Fixture','2020-01-01Z');
    insert into public.areas(id,slug,name) values ('${area}','puerto-princesa','Puerto Princesa');
    insert into public.places(id,title,slug,status,accessibility)
      values ('${beach}','Fixture Beach','fixture-beach','publish',array['Boat']);
    insert into public.itineraries(id,user_id,title,start_date,end_date,area_id,notes)
      values ('${trip}','${owner}','Fixture trip','2040-05-10','2040-05-10','${area}','Never send owner notes');
    insert into public.itinerary_days(id,itinerary_id,day_number) values ('${day}','${trip}',1);
    insert into public.itinerary_items(id,itinerary_id,day_id,place_id,position,start_time,end_time,notes)
      values ('${stop}','${trip}','${day}','${beach}',0,'12:00','14:00','Never send stop notes');
  `);
  const register = (user, installation_id, token) =>
    account(db, user, "register", {
      installation_id,
      token,
      platform: "android",
    });
  await register(owner, phone, "ExpoPushToken[fixture-owner]");
  await register(guest, phone2, "ExpoPushToken[fixture-guest]");
  await db.exec(
    "update private.push_devices set last_seen='2040-05-01T00:00:00Z'",
  );
  return db;
}

test("trip reminders enforce ownership, follow edited dates, and expire in Philippine time", async (t) => {
  const db = await setup(t);
  await assert.rejects(
    account(db, guest, "trip", { trip_id: trip, enabled: true }),
    { code: "42501" },
  );
  await assert.rejects(
    asUser(db, owner, "select * from private.push_devices"),
    { code: "42501" },
  );
  await assert.rejects(
    asUser(db, owner, "select * from public.push_claim(80,now())"),
    { code: "42501" },
  );
  await account(db, owner, "trip", {
    trip_id: trip,
    enabled: true,
    lead_minutes: 180,
  });

  assert.equal((await claim(db, "2040-05-07T00:59:59Z")).length, 0);
  await db.exec(
    `update public.itineraries set start_date='2040-05-11',end_date='2040-05-11' where id='${trip}'`,
  );
  assert.equal((await claim(db, "2040-05-07T01:00:00Z")).length, 0);
  const [countdown] = await claim(db, "2040-05-08T01:00:00Z");
  assert.equal(countdown.kind, "countdown");
  assert.equal(countdown.data.trip_id, trip);
  assert.equal(countdown.data.owner, owner);
  assert.equal(countdown.data.delivery_id, countdown.delivery_id);
  assert.doesNotMatch(JSON.stringify(countdown), /Never send/);
  assert.equal((await claim(db, "2040-05-08T01:01:00Z")).length, 0);

  const [checklist] = await claim(db, "2040-05-10T10:00:00Z");
  assert.equal(checklist.kind, "checklist");
  assert.match(checklist.body, /dry bag/);
  const [next] = await claim(db, "2040-05-11T01:00:00Z");
  assert.equal(next.kind, "next_stop");
  assert.equal(next.data.stop_id, stop);
  assert.match(next.title, /12:00 PM/);
  const [summary] = await claim(db, "2040-05-11T03:00:00Z");
  assert.equal(summary.kind, "day");
  assert.match(summary.body, /1 stop planned/);

  await db.exec(
    `update private.push_trips set active_stop_id='${stop}',snoozed_until='2040-05-11T05:15:00Z' where trip_id='${trip}'`,
  );
  assert.equal((await claim(db, "2040-05-11T05:00:00Z")).length, 0);
  const [end] = await claim(db, "2040-05-11T05:15:00Z");
  assert.equal(end.kind, "stop_end");
  assert.match(end.title, /2:00 PM/);
  await db.exec(`delete from public.itineraries where id='${trip}'`);
  assert.equal((await claim(db, "2040-05-11T05:16:00Z")).length, 0);
});

test("campaigns require MFA, respect opt-in and the weekly cap, and retain a result history", async (t) => {
  const db = await setup(t);
  await assert.rejects(studio(db, guest, "save", draft), { code: "42501" });
  await assert.rejects(studio(db, admin, "save", draft, "aal1"), {
    code: "42501",
  });
  assert.equal(
    (await studio(db, admin, "list", {})).rows[0].result.weekly_promotions,
    2,
  );
  await studio(db, admin, "save", draft);
  await account(db, owner, "preferences", { inspiration: true });

  const keys = [campaign, id(1499), id(1500), id(1501)];
  for (const [index, key] of keys.entries()) {
    if (key !== campaign)
      await studio(db, admin, "save", { ...draft, id: key });
    await db.exec(
      `update private.push_campaigns set state='scheduled',scheduled_at='2040-05-0${index + 2}T02:00:00Z',expires_at='2040-05-0${index + 2}T04:00:00Z' where id='${key}'`,
    );
  }

  const [first] = await claim(db, "2040-05-02T02:00:00Z");
  assert.equal(first.data.owner, owner);
  assert.equal(first.kind, "promotion");
  await asUser(
    db,
    null,
    `select public.push_results(${arg([{ id: first.delivery_id, status: "submitted", ticket_id: "synthetic-ticket" }])})`,
    "aal1",
    "service_role",
  );
  await asUser(
    db,
    null,
    `select public.push_results(${arg([{ id: first.delivery_id, status: "accepted" }])})`,
    "aal1",
    "service_role",
  );
  assert.equal((await claim(db, "2040-05-02T02:01:00Z")).length, 0);
  assert.equal((await claim(db, "2040-05-03T02:00:00Z")).length, 1);
  assert.equal((await claim(db, "2040-05-04T02:00:00Z")).length, 0);
  await studio(db, admin, "cap", { weekly_promotions: 3 });
  assert.equal((await claim(db, "2040-05-04T02:01:00Z")).length, 1);
  await account(db, guest, "preferences", { inspiration: true });
  await studio(db, admin, "cancel", { id: keys[3] });
  assert.equal((await claim(db, "2040-05-05T02:00:00Z")).length, 0);
  const listed = (await studio(db, admin, "list", {})).rows[0].result;
  assert.equal(
    listed.campaigns.find((entry) => entry.id === campaign).submitted,
    1,
  );
  assert.equal(
    listed.campaigns.find((entry) => entry.id === keys[3]).state,
    "cancelled",
  );

  // Reinstalling on the same device can replace the old account's token binding.
  await account(db, guest, "register", {
    installation_id: phone2,
    token: "ExpoPushToken[fixture-owner]",
    platform: "android",
  });
  assert.equal(
    (
      await db.query(
        `select user_id from private.push_devices where token='ExpoPushToken[fixture-owner]'`,
      )
    ).rows[0].user_id,
    guest,
  );
});

test("verified destination notices target only opted-in travelers with the planned stop", async (t) => {
  const db = await setup(t);
  await account(db, owner, "trip", { trip_id: trip, enabled: true });
  await account(db, guest, "preferences", {
    trip_reminders: true,
    inspiration: true,
  });
  await studio(db, admin, "save", {
    ...draft,
    kind: "trip_update",
    place_id: beach,
    verification: "Operator confirmation",
    title: "A planned stop has changed",
  });
  await db.exec(
    `update private.push_campaigns set state='scheduled',scheduled_at='2040-05-09T04:00:00Z',expires_at='2040-05-09T05:00:00Z' where id='${campaign}'`,
  );
  const rows = await claim(db, "2040-05-09T04:01:00Z");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, "trip_update");
  assert.equal(rows[0].data.owner, owner);
  assert.equal(rows[0].data.stop_id, stop);
  assert.equal(rows[0].data.day_id, day);
});
