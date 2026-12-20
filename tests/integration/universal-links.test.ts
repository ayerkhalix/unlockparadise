import assert from "node:assert/strict";
import { test } from "node:test";
import { GET } from "../../src/app/.well-known/apple-app-site-association/route";

test("destination links associate with the iOS TestFlight bundle", async (t) => {
  const previousTeam = process.env.IOS_APP_LINK_TEAM_ID;
  t.after(() => {
    if (previousTeam === undefined) delete process.env.IOS_APP_LINK_TEAM_ID;
    else process.env.IOS_APP_LINK_TEAM_ID = previousTeam;
  });
  process.env.IOS_APP_LINK_TEAM_ID = "A1B2C3D4E5";

  const response = GET();

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    applinks: {
      details: [
        {
          appIDs: ["A1B2C3D4E5.ph.unlockparadise.ios"],
          components: [{ "/": "/place/*" }],
        },
      ],
    },
  });
});
