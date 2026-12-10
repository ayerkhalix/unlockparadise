export function GET() {
  const teamId = process.env.IOS_APP_LINK_TEAM_ID?.trim();
  const details =
    teamId && /^[A-Z0-9]{10}$/.test(teamId)
      ? [
          {
            appIDs: [`${teamId}.ph.unlockparadise.mobile`],
            components: [{ "/": "/place/*" }],
          },
        ]
      : [];

  return Response.json(
    { applinks: { details } },
    { headers: { "Cache-Control": "public, max-age=300" } },
  );
}
