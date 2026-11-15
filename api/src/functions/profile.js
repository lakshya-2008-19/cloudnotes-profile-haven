"use strict";

const { app } = require("@azure/functions");
const { protectedHandler, readJson } = require("../lib/http");
const { createProfilesService } = require("../lib/profiles");

app.http("profile", {
  methods: ["GET", "PUT"],
  authLevel: "anonymous", // sign-in is enforced by protectedHandler (CloudNotes session token)
  route: "profile",
  handler: protectedHandler(async ({ request, principal, supabase }) => {
    const service = createProfilesService(supabase);
    if (request.method === "PUT") {
      const profile = await service.save(principal.userId, await readJson(request));
      return { status: 200, jsonBody: { profile } };
    }
    return { status: 200, jsonBody: { profile: await service.get(principal.userId) } };
  }),
});
