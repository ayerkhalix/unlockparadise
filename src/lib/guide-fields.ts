import { z } from "zod";
import { guideDisplayFields } from "./permissions/display";

export const guideFactLabels = {
  difficulty: "Difficulty",
  entrance_fee: "Entrance fee",
  boat_fare: "Boat fare",
  guide_fee: "Guide fee",
  hours: "Opening hours",
  contributor: "Contributor credit",
  website: "Website",
  facebook: "Facebook",
  instagram: "Instagram",
  booking_url: "Booking link",
} as const;

export const httpsLink = z
  .string()
  .max(2048)
  .trim()
  .refine((value) => {
    try {
      const url = new URL(value);
      return (
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        !/[\s\\]/.test(value)
      );
    } catch {
      return false;
    }
  }, "Enter an HTTPS link.");

const text = z.string().trim().min(1).max(280).optional();
export const guideFactsInput = z
  .object({
    difficulty: text,
    entrance_fee: text,
    boat_fare: text,
    guide_fee: text,
    hours: text,
    contributor: text,
    website: httpsLink.optional(),
    facebook: httpsLink.optional(),
    instagram: httpsLink.optional(),
    booking_url: httpsLink.optional(),
  })
  .strict();

export const guideDisplayOverrides = z.partialRecord(
  z.enum(guideDisplayFields),
  z.boolean(),
);

const duration = z.number().finite().min(0).max(100000).nullable();
export const travelLegInput = z
  .object({
    mode: z.enum([
      "Road",
      "Car",
      "Motorcycle",
      "4x4",
      "Boat",
      "Hike",
      "Walk",
      "Other",
    ]),
    from: z.string().trim().min(1, "Enter a starting point.").max(200),
    to: z.string().trim().min(1, "Enter an arrival point.").max(200),
    minutes: duration,
    max_minutes: duration,
    wait_minutes: duration,
  })
  .strict()
  .refine(
    (leg) =>
      leg.max_minutes == null ||
      (leg.minutes != null && leg.max_minutes >= leg.minutes),
    {
      path: ["max_minutes"],
      message: "Enter a maximum that is at least the minimum.",
    },
  );

export type TravelLeg = z.infer<typeof travelLegInput>;
export type GuideFacts = z.infer<typeof guideFactsInput>;
