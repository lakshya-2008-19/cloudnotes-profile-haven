"use strict";

const { app } = require("@azure/functions");
const { protectedHandler, readJson } = require("../lib/http");
const { createFoldersService } = require("../lib/folders");

app.http("folders", {
  methods: ["GET", "POST"],
  authLevel: "anonymous", // sign-in is enforced by protectedHandler (CloudNotes session token)
  route: "folders",
  handler: protectedHandler(async ({ request, principal, supabase }) => {
    const service = createFoldersService(supabase);
    if (request.method === "POST") {
      const name = await service.add(principal.userId, await readJson(request));
      return { status: 201, jsonBody: { name } };
    }
    return { status: 200, jsonBody: { folders: await service.list(principal.userId) } };
  }),
});

app.http("folderByName", {
  methods: ["DELETE"],
  authLevel: "anonymous",
  route: "folders/{name}",
  handler: protectedHandler(async ({ request, principal, supabase }) => {
    const moved = await createFoldersService(supabase).remove(
      principal.userId,
      request.params.name,
    );
    return { status: 200, jsonBody: { moved } };
  }),
});
