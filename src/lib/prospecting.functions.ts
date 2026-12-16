import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import {
  runCompanySearch,
  runConsultant,
  runMessageGeneration,
  runQualification,
} from "./prospecting.server";

export const searchCompanies = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        city: z.string().trim().min(2).max(80),
        state: z.string().trim().max(40),
        country: z.string().trim().min(2).max(40),
        radiusKm: z.number().int().min(1).max(50),
        segment: z.string().trim().min(2).max(60),
        quantity: z.number().int().min(1).max(60),
      })
      .parse(d),
  )
  .handler(({ data, context }) => runCompanySearch(context.supabase, context.userId, data));

export const qualifyLead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ leadId: z.string().uuid() }).parse(d))
  .handler(({ data, context }) => runQualification(context.supabase, context.userId, data.leadId));

export const generateMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ leadId: z.string().uuid(), productSlug: z.string().max(60).nullable() }).parse(d),
  )
  .handler(({ data, context }) =>
    runMessageGeneration(context.supabase, context.userId, data.leadId, data.productSlug),
  );

export const askConsultant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        leadId: z.string().uuid().nullable(),
        turns: z
          .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(4000) }))
          .min(1)
          .max(30),
      })
      .parse(d),
  )
  .handler(({ data, context }) => runConsultant(context.supabase, data.leadId, data.turns));

export const integrationStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(() => ({
    googleMaps: Boolean(process.env["GOOGLE_MAPS_API_KEY"] && process.env["LOVABLE_API_KEY"]),
    ai: Boolean(process.env["LOVABLE_API_KEY"]),
    whatsappCloud: Boolean(process.env["WHATSAPP_CLOUD_TOKEN"]),
  }));
