import { z } from "zod";

// Slot schema: { start: "HH:mm", end: "HH:mm" }
const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;

const peakSlotSchema = z.object({
  start: z.string().regex(timeRegex, { message: "Start time must be in HH:mm format" }),
  end: z.string().regex(timeRegex, { message: "End time must be in HH:mm format" }),
  timeSlotId: z.string().regex(/^[a-f\d]{24}$/i, { message: "Invalid timeSlotId" }),
}).refine(
  (slot) => {
    // compare time strings: "09:00" < "18:00"
    return slot.start < slot.end;
  },
  { message: "Slot 'end' time must be after 'start' time", path: ["end"] }
);

const alternativeSlotSchema = z.object({
  start: z.string().regex(timeRegex, { message: "Start time must be in HH:mm format" }),
  end: z.string().regex(timeRegex, { message: "End time must be in HH:mm format" }),
  timeSlotId: z
    .string()
    .regex(/^[a-f\d]{24}$/i, { message: "Invalid timeSlotId" })
    .optional(),
}).refine(
  (slot) => {
    // compare time strings: "09:00" < "18:00"
    return slot.start < slot.end;
  },
  { message: "Slot 'end' time must be after 'start' time", path: ["end"] }
);

export const userAvailabilitySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: "Date must be in YYYY-MM-DD format" }),
  isAvailable: z.boolean(),
  peakSlots: z
    .array(peakSlotSchema)
    .optional()
    .default([]),
  alternativeSlots: z
    .array(alternativeSlotSchema)
    .optional()
    .default([]),
}).superRefine((data, ctx) => {
    if (data.isAvailable === true) {
      if (!data.peakSlots || data.peakSlots.length === 0) {
        ctx.addIssue({
          path: ["peakSlots"],
          code: z.ZodIssueCode.custom,
          message: "At least one Peak slot is required when availability is enabled.",
        });
      }
    }
    // When isAvailable is false, no slot requirements.
  });
  
