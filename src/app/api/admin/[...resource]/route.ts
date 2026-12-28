import { z } from "zod";
import {
  api,
  ApiError,
  input,
  json,
  verifyOrigin,
  databaseError,
} from "@/lib/http";
import { requireStaff } from "@/lib/auth/session";
import { privilegedSupabase } from "@/lib/supabase/server";
import { placeInput, uuid } from "@/lib/validation";
import { safeHtml } from "@/lib/html";
import { studioResources, studioGET, studioMutation } from "@/lib/admin-studio";
import { placeWithWorkingDraft } from "@/lib/place-drafts";
import { rateLimit } from "@/lib/rate-limit";
import { discoveryCounts } from "@/lib/repositories/maps";
import { isMissingAreaCategoryTable } from "@/lib/category-display";
type Context = { params: Promise<{ resource: string[] }> };
export async function GET(request: Request, { params }: Context) {
  return api(async () => {
    const { resource } = await params;
    if (studioResources.has(resource[0])) return studioGET(request, resource);
    const current = await requireStaff(request);
    const [name, id] = resource;
    const url = new URL(request.url);
    if (name === "media" && id && resource[2] === "preview") {
      const result = await current.db
        .from("media")
        .select("object_path")
        .eq("id", uuid.parse(id))
        .eq("bucket", "profile-private")
        .eq("status", "pending")
        .maybeSingle();
      databaseError(result.error);
      if (!result.data) throw new ApiError(404, "Photo unavailable.");
      const { data, error } = await privilegedSupabase()
        .storage.from("profile-private")
        .createSignedUrl(result.data.object_path, 60);
      if (error || !data) throw new ApiError(404, "Photo unavailable.");
      return new Response(null, {
        status: 307,
        headers: {
          Location: data.signedUrl,
          "Cache-Control": "private,no-store",
        },
      });
    }
    const offset = z.coerce
      .number()
      .int()
      .min(0)
      .max(100000)
      .parse(url.searchParams.get("offset") || 0);
    if (name === "metrics") {
      const result = await current.db.rpc("admin_metrics");
      databaseError(result.error);
      return json(result.data);
    }
    if (name === "places") {
      const status = url.searchParams.get("status");
      const working = !id && status === "working";
      let query = current.db
        .from("places")
        .select(
          id
            ? "*,place_details(*),place_areas(area_id),place_categories(category_id),place_media(kind,position,media_id,focal_x,focal_y)"
            : `id,title,slug,status,listing_types,vip_content,premium_content,published_at,updated_at,place_areas${url.searchParams.get("area") ? "!inner" : ""}(area_id,areas(name)),place_categories${url.searchParams.get("category") ? "!inner" : ""}(category_id,categories(name)),place_media(kind,position,media_id,focal_x,focal_y),place_working_drafts${working ? "!inner" : ""}(updated_at)`,
          { count: "exact" },
        );
      if (id) {
        query = query.eq("id", uuid.parse(id));
      } else {
        const search = url.searchParams.get("search");
        if (search)
          query = query.ilike("title", "%" + search.replace(/[%_]/g, "") + "%");
        if (status === "active") query = query.neq("status", "archived");
        else if (working) query = query.eq("status", "publish");
        else if (status)
          query = query.eq(
            "status",
            z.enum(["publish", "draft", "archived"]).parse(status),
          );
        const area = url.searchParams.get("area");
        if (area) query = query.eq("place_areas.area_id", uuid.parse(area));
        const category = url.searchParams.get("category");
        if (category)
          query = query.eq(
            "place_categories.category_id",
            uuid.parse(category),
          );
        const access = url.searchParams.get("access");
        if (access === "vip") query = query.eq("vip_content", true);
        else if (access === "standard") query = query.eq("vip_content", false);
      }
      const result = await query
        .order(
          url.searchParams.get("sort") === "title" ? "title" : "updated_at",
          { ascending: url.searchParams.get("sort") === "title" },
        )
        .order("id")
        .range(offset, offset + 24);
      databaseError(result.error);
      if (id && result.data?.[0]) {
        const draft = await current.db
          .from("place_working_drafts")
          .select("body,base_updated_at,updated_at")
          .eq("place_id", id)
          .maybeSingle();
        databaseError(draft.error);
        if (draft.data)
          return json({
            data: [
              placeWithWorkingDraft(
                result.data[0] as unknown as Record<string, unknown>,
                draft.data,
              ),
            ],
            count: result.count,
          });
      }
      return json({ data: result.data, count: result.count });
    }
    if (name === "area-categories") {
      const result = await current.db
        .from("area_category_display")
        .select("category_id,visible,media_id")
        .eq("area_id", uuid.parse(id));
      if (isMissingAreaCategoryTable(result.error))
        throw new ApiError(
          503,
          "Apply the area category migration to manage area overrides.",
        );
      databaseError(result.error);
      const counts = await discoveryCounts();
      return json({ data: result.data, availability: counts.availability });
    }
    if (name === "taxonomy") {
      const results = await Promise.all([
        current.db
          .from("areas")
          .select("*")
          .order("display_order")
          .order("name"),
        current.db
          .from("categories")
          .select("*,taxonomy_media(media_id)")
          .order("display_order")
          .order("name"),
      ]);
      results.forEach((r) => databaseError(r.error));
      return json({ areas: results[0].data, categories: results[1].data });
    }
    const allowed: Record<string, string> = {
      media: "media",
      reviews: "reviews",
      users: "profiles",
      memberships: "subscriptions",
      entitlements: "entitlements",
      settings: "app_settings",
      contacts: "contact_messages",
      activity: "audit_logs",
      payments: "payment_transactions",
      events: "payment_events",
    };
    if (!allowed[name]) throw new ApiError(404, "Resource not found.");
    if (
      [
        "users",
        "memberships",
        "entitlements",
        "settings",
        "contacts",
        "activity",
        "payments",
        "events",
      ].includes(name)
    )
      await requireStaff(request, true);
    const fields =
      name === "users"
        ? "id,legacy_id,display_name,created_at,user_roles(role),entitlements(id,source,subscription_id,starts_at,expires_at,revoked_at),subscriptions(id,status,plan_id,paid_through,provider,created_at),payment_transactions(id,status,amount_centavos,paid_at,provider_payment_id)"
        : name === "memberships"
          ? "id,user_id,kind,status,plan_id,paid_through,provider,created_at"
          : name === "reviews"
            ? "id,place_id,author_name,rating,title,body,status,created_at,places(title),updated_at"
            : name === "activity"
              ? "id,actor_id,action,table_name,record_id,at,summary"
              : "*";
    let query = current.db
      .from(allowed[name])
      .select(fields, { count: "exact" });
    const search = url.searchParams.get("search");
    if (name === "users" && id) query = query.eq("id", uuid.parse(id));
    if (name === "users" && search)
      query = query.ilike(
        "display_name",
        "%" + search.replace(/[%_]/g, "").slice(0, 100) + "%",
      );
    if (name === "reviews") {
      if (id) query = query.eq("id", uuid.parse(id));
      const status = url.searchParams.get("status");
      if (status)
        query = query.eq(
          "status",
          z.enum(["pending", "approved", "rejected"]).parse(status),
        );
      if (search)
        query = query.ilike(
          "body",
          "%" + search.replace(/[%_]/g, "").slice(0, 100) + "%",
        );
    }
    if (name === "activity" && search)
      query = query.ilike(
        "table_name",
        "%" + search.replace(/[%_]/g, "").slice(0, 100) + "%",
      );
    if (name === "media") {
      const visibility = url.searchParams.get("visibility");
      const status = url.searchParams.get("status");
      if (visibility === "public" || visibility === "destination") {
        query = query
          .in(
            "bucket",
            visibility === "public"
              ? ["destination-public"]
              : ["destination-public", "destination-private"],
          )
          .in("status", ["ready", "legacy"]);
      }
      if (status)
        query = query.eq(
          "status",
          z
            .enum(["ready", "legacy", "pending", "rejected", "missing"])
            .parse(status),
        );
      if (search) {
        if (z.string().uuid().safeParse(search).success) {
          query = query.eq("id", search);
        } else {
          const pattern = search
            .slice(0, 120)
            .replace(/[\\%_]/g, "\\$&")
            .replace(/[\\"]/g, "\\$&")
            .replace(/\*/g, "%");
          const value = `"%${pattern}%"`;
          const filters = [
            `alt.ilike.${value}`,
            `metadata->>title.ilike.${value}`,
          ];
          if (/^\d{1,10}$/.test(search))
            filters.push(`legacy_id.eq.${Number(search)}`);
          query = query.or(filters.join(","));
        }
      }
    }
    query = query.order(
      name === "activity" ? "at" : name === "settings" ? "key" : "created_at",
      { ascending: name === "settings" },
    );
    if (name === "media") query = query.order("id");
    const result = await query.range(offset, offset + 24);
    databaseError(result.error);
    if (name === "reviews" && id) {
      const history = await current.db.rpc("admin_review_history", { rid: id });
      databaseError(history.error);
      return json({
        data: result.data,
        count: result.count,
        history: history.data,
      });
    }
    return json({ data: result.data, count: result.count });
  });
}
export async function POST(request: Request, { params }: Context) {
  return api(async () => {
    verifyOrigin(request);
    const { resource } = await params;
    if (studioResources.has(resource[0]))
      return studioMutation(request, resource);
    const current = await requireStaff(request);
    await rateLimit("admin-write", current.user.id, 90, 60);
    const [name] = resource;
    if (name === "places") {
      const body = await input(request, placeInput, 512000);
      body.description = safeHtml(body.description);
      body.content = safeHtml(body.content);
      const result = await current.db.rpc("admin_save_place", {
        pid: null,
        body,
      });
      databaseError(result.error);
      return json({ id: result.data }, 201);
    }
    if (name === "areas" || name === "categories") {
      const body = await input(
        request,
        z.object({
          slug: z
            .string()
            .regex(/^[a-z0-9-]+$/)
            .max(100),
          name: z.string().min(1).max(100),
          description: z.string().max(10000).default(""),
          display_order: z.number().int().optional(),
          map_zoom: z.number().min(7).max(17).optional(),
          latitude: z.number().min(-90).max(90).nullable().optional(),
          longitude: z.number().min(-180).max(180).nullable().optional(),
          visible: z.boolean().optional(),
        }),
      );
      if (name === "categories") {
        delete body.map_zoom;
        delete body.latitude;
        delete body.longitude;
        delete body.visible;
      } else {
        if (
          (body.latitude == null) !== (body.longitude == null) ||
          (body.visible !== false && body.latitude == null)
        )
          throw new ApiError(
            400,
            "Set both coordinates before showing a map pin.",
          );
      }
      const result = await current.db
        .from(name)
        .insert(body)
        .select("id")
        .single();
      databaseError(result.error);
      return json({ data: result.data }, 201);
    }
    if (name === "entitlements") {
      await requireStaff(request, true);
      const body = await input(
        request,
        z.object({
          user_id: uuid,
          expires_at: z.iso.datetime().nullable(),
          reason: z.string().trim().min(5).max(1000),
        }),
      );
      if (body.expires_at && Date.parse(body.expires_at) <= Date.now())
        throw new ApiError(400, "Choose a future expiration.");
      const result = await current.db
        .from("entitlements")
        .insert({ ...body, source: "manual" })
        .select("id")
        .single();
      databaseError(result.error);
      return json({ data: result.data }, 201);
    }
    throw new ApiError(404, "Operation not found.");
  });
}
export async function PATCH(request: Request, { params }: Context) {
  return api(async () => {
    verifyOrigin(request);
    const { resource } = await params;
    if (studioResources.has(resource[0]))
      return studioMutation(request, resource);
    const current = await requireStaff(request);
    await rateLimit("admin-write", current.user.id, 90, 60);
    const [name, id, action] = resource;
    if (name === "places" && id) {
      uuid.parse(id);
      if (action === "archive" && resource.length === 3) {
        const body = await input(
          request,
          z
            .object({ expected_updated_at: z.iso.datetime({ offset: true }) })
            .strict(),
          2048,
        );
        const result = await current.db.rpc("admin_archive_place", {
          pid: id,
          ...body,
        });
        if (result.error?.code === "PT409")
          throw new ApiError(
            409,
            "This Place changed. Refresh the list before archiving it.",
          );
        databaseError(result.error);
        return json({ id: result.data });
      }
      if (action === "discard-draft") {
        const value = await input(
          request,
          z.object({ revision: z.iso.datetime({ offset: true }) }).strict(),
          2048,
        );
        const result = await current.db.rpc("discard_place_working_draft", {
          pid: id,
          revision: value.revision,
        });
        databaseError(result.error);
        return json({ discarded: true });
      }
      if (action) throw new ApiError(404, "Operation not found.");
      const body = await input(request, placeInput, 512000);
      body.description = safeHtml(body.description);
      body.content = safeHtml(body.content);
      const result = await current.db.rpc("admin_save_place", {
        pid: id,
        body,
      });
      databaseError(result.error);
      return json({ id: result.data });
    }
    if (name === "reviews" && id) {
      const body = await input(
        request,
        z.object({ status: z.enum(["pending", "approved", "rejected"]) }),
      );
      const result = await current.db
        .from("reviews")
        .update(body)
        .eq("id", uuid.parse(id))
        .select("id")
        .single();
      databaseError(result.error);
      return json({ data: result.data });
    }
    if (name === "media" && id) {
      const mediaId = uuid.parse(id);
      const body = await input(
        request,
        z.object({
          alt: z.string().max(1000).optional(),
          status: z.enum(["ready", "rejected"]).optional(),
        }),
      );
      let query = current.db.from("media").update(body).eq("id", mediaId);
      if (body.status === "ready") {
        const { data: media, error } = await current.db
          .from("media")
          .select("bucket,object_path,status")
          .eq("id", mediaId)
          .maybeSingle();
        databaseError(error);
        if (!media) throw new ApiError(404, "Image unavailable.");
        if (media.status !== "ready") {
          const canApprove =
            media.status === "pending" && media.bucket === "profile-private";
          if (!canApprove && media.status !== "rejected")
            throw new ApiError(
              409,
              "Upload the original to make this photo available.",
            );
          const storage =
            media.bucket === "profile-private"
              ? privilegedSupabase().storage
              : current.db.storage;
          const object = await storage
            .from(media.bucket)
            .info(media.object_path);
          if (object.error || !object.data)
            throw new ApiError(409, "The stored photo could not be verified.");
        }
        query = query.eq("status", media.status);
      } else if (body.status === "rejected") {
        query = query.eq("status", "ready");
      }
      const result = await query.select("id").maybeSingle();
      databaseError(result.error);
      if (!result.data)
        throw new ApiError(409, "The photo changed. Reload the media library.");
      return json({ data: result.data });
    }
    if (name === "area-categories") {
      const area = uuid.parse(id);
      const entries = await input(
        request,
        z
          .array(
            z
              .object({
                category_id: uuid,
                visible: z.boolean(),
                media_id: uuid.nullable(),
              })
              .strict(),
          )
          .min(1)
          .max(250)
          .refine(
            (rows) =>
              new Set(rows.map((row) => row.category_id)).size === rows.length,
            "Save one setting per category.",
          ),
        64000,
      );
      const result = await current.db
        .from("area_category_display")
        .upsert(
          entries.map((entry) => ({ ...entry, area_id: area })),
          {
            onConflict: "area_id,category_id",
          },
        )
        .select("category_id,visible,media_id");
      if (isMissingAreaCategoryTable(result.error))
        throw new ApiError(
          503,
          "Apply the area category migration to manage area overrides.",
        );
      databaseError(result.error);
      return json({ data: result.data });
    }
    if (name === "areas" || name === "categories") {
      const body = await input(
        request,
        z.object({
          name: z.string().min(1).max(100),
          description: z.string().max(10000),
          display_order: z.number().int().optional(),
          visible: z.boolean().optional(),
          map_zoom: z.number().min(7).max(17).optional(),
          latitude: z.number().min(-90).max(90).nullable().optional(),
          longitude: z.number().min(-180).max(180).nullable().optional(),
          tile_media_id: uuid.nullable().optional(),
        }),
      );
      if (name === "categories") {
        delete body.visible;
        delete body.map_zoom;
        delete body.latitude;
        delete body.longitude;
        const result = await current.db.rpc("update_place_category", {
          cid: uuid.parse(id),
          body,
        });
        databaseError(result.error);
        return json({ data: { id: result.data } });
      }
      delete body.tile_media_id;
      if (body.visible && (body.latitude == null || body.longitude == null))
        throw new ApiError(
          400,
          "Set both coordinates before showing a map pin.",
        );
      if (body.latitude !== undefined || body.longitude !== undefined) {
        if ((body.latitude == null) !== (body.longitude == null))
          throw new ApiError(400, "Enter both map coordinates.");
      }
      const result = await current.db
        .from(name)
        .update(body)
        .eq("id", uuid.parse(id))
        .select("id")
        .single();
      databaseError(result.error);
      return json({ data: result.data });
    }
    await requireStaff(request, true);
    if (name === "users" && id) {
      uuid.parse(id);
      const body = await input(
        request,
        z
          .object({
            role: z.enum(["admin", "editor", "order_manager"]).nullable(),
          })
          .strict(),
      );
      const result = body.role
        ? await current.db
            .from("user_roles")
            .upsert({ user_id: id, role: body.role })
        : await current.db.from("user_roles").delete().eq("user_id", id);
      databaseError(result.error);
      return json({ updated: true });
    }
    if (name === "entitlements" && id) {
      const body = await input(request, z.object({ revoke: z.literal(true) }));
      void body;
      const result = await current.db
        .from("entitlements")
        .update({ revoked_at: new Date().toISOString() })
        .eq("id", uuid.parse(id));
      databaseError(result.error);
      return json({ updated: true });
    }
    if (name === "settings" && id) {
      const body = await input(
        request,
        z.object({ value: z.unknown(), previous: z.unknown().optional() }),
      );
      let update = current.db
        .from("app_settings")
        .update({ value: body.value })
        .eq("key", id);
      if (id === "place_display") {
        if (!body.previous)
          throw new ApiError(409, "Refresh settings before saving.");
        update = update.eq("value", JSON.stringify(body.previous));
      }
      const result = await update.select("key").maybeSingle();
      if (!result.error && !result.data)
        throw new ApiError(409, "Settings changed. Refresh before saving.");
      databaseError(result.error);
      return json({ updated: true });
    }
    throw new ApiError(404, "Operation not found.");
  });
}
export async function DELETE(request: Request, { params }: Context) {
  return api(async () => {
    const { resource } = await params;
    if (resource[0] === "merchandise") return studioMutation(request, resource);
    verifyOrigin(request);
    const current = await requireStaff(request, true);
    const [name, id] = resource;
    uuid.parse(id);
    if (name === "places") {
      const body = await input(
        request,
        z
          .object({
            confirm_slug: z.string().min(1).max(240),
            expected_updated_at: z.iso.datetime({ offset: true }).optional(),
          })
          .strict(),
        2048,
      );
      const result = await current.db.rpc(
        body.expected_updated_at
          ? "admin_delete_place_at_revision"
          : "admin_delete_place",
        { pid: id, ...body },
      );
      if (result.error?.code === "23503")
        throw new ApiError(
          409,
          "This listing is linked to traveler or recommendation data. Set its status to Archived to hide it and keep that history.",
        );
      if (result.error?.code === "PT412")
        throw new ApiError(409, "Archive this listing before deleting it.");
      if (result.error?.code === "22023")
        throw new ApiError(400, "Confirm the listing’s exact slug.");
      if (result.error?.code === "PT409")
        throw new ApiError(
          409,
          "This listing changed. Refresh the list before deleting it.",
        );
      databaseError(result.error);
      return json({ deleted: true });
    }
    if (name === "areas" || name === "categories") {
      const result = await current.db
        .from(name)
        .delete()
        .eq("id", id)
        .select("id");
      databaseError(result.error);
      return json({ deleted: Boolean(result.data?.length) });
    }
    if (name === "media") {
      const body = await input(request, z.object({ confirm_id: uuid }));
      if (body.confirm_id !== id)
        throw new ApiError(400, "Confirm the exact media identifier.");
      const references = await Promise.all([
        current.db
          .from("area_category_display")
          .select("media_id")
          .eq("media_id", id)
          .limit(1),
        current.db
          .from("merch_brands")
          .select("image_media_id")
          .eq("image_media_id", id)
          .limit(1),
        current.db
          .from("place_working_drafts")
          .select("place_id")
          .contains("body", { cover_id: id })
          .limit(1),
        current.db
          .from("place_working_drafts")
          .select("place_id")
          .contains("body", { gallery: [id] })
          .limit(1),
      ]);
      for (const reference of references) databaseError(reference.error);
      if (references.some(({ data }) => data?.length))
        throw new ApiError(
          409,
          "Remove this photo from its area category, brand, or saved Place draft before deleting it.",
        );
      const prepared = await current.db.rpc("admin_prepare_media_delete", {
        mid: id,
      });
      databaseError(prepared.error);
      const files = [
        {
          bucket: prepared.data.bucket,
          object_path: prepared.data.object_path,
        },
        ...(prepared.data.variants || []),
      ];
      for (const file of files) {
        const removed = await current.db.storage
          .from(file.bucket)
          .remove([file.object_path]);
        if (removed.error)
          throw new ApiError(
            503,
            "Media cleanup could not finish. The asset remains revoked for retry.",
          );
      }
      const result = await current.db.from("media").delete().eq("id", id);
      databaseError(result.error);
      return json({ deleted: true });
    }
    throw new ApiError(404, "Deletion is not available for this resource.");
  });
}
