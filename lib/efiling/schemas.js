import { z } from "zod";
import { STATUS_KEYS, DOC_GROUPS, PORTALS, PAGE_KEYS } from "./portals.js";

// Request-body schemas for /api/efiling/* and /api/ext/v1/*.

const text = (max = 500) => z.string().trim().max(max);
const optText = (max = 500) => text(max).optional().nullable();
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
  .optional()
  .nullable()
  .or(z.literal(""));

export const createFilingSchema = z.object({
  caseNo: text(100).min(1),
  title: optText(200),
  portal: z.enum(Object.keys(PORTALS)).default("ecourts"),
  filingSide: z.enum(["petitioner", "respondent"]).default("petitioner"),
});

export const updateFilingSchema = z.object({
  title: optText(200),
  portal: z.enum(Object.keys(PORTALS)).optional(),
  filingSide: z.enum(["petitioner", "respondent"]).optional(),
  pack: z.record(z.string(), z.any()).optional(),
  efilingNo: optText(60),
  deficitFeeAmount: z.union([z.number(), z.string()]).optional().nullable(),
  deficitFeeDue: isoDate,
  defectDueDate: isoDate,
  notes: optText(4000),
});

export const statusSchema = z.object({
  status: z.enum(STATUS_KEYS),
  note: optText(1000),
  portalLabel: optText(300),
});

export const documentsSchema = z.object({
  documents: z
    .array(
      z.object({
        attachmentId: z.string().uuid(),
        docGroup: z.enum(DOC_GROUPS.map((g) => g.key)).default("other"),
        label: optText(200),
        required: z.boolean().optional(),
        defectId: z.string().uuid().optional().nullable(),
      })
    )
    .max(100),
});

export const defectCreateSchema = z.object({
  items: z
    .array(z.object({ description: text(2000).min(1), portalRef: optText(100) }))
    .min(1)
    .max(100),
  source: z.enum(["manual", "extension"]).optional(),
});

export const defectUpdateSchema = z.object({
  status: z.enum(["open", "cured", "refiled"]).optional(),
  cureNote: optText(2000),
  description: optText(2000),
});

export const registerSchema = z.object({
  cnr: text(40).min(1),
  registrationNo: optText(80),
  registeredOn: isoDate,
  updateMatter: z.boolean().default(true),
});

export const reminderSchema = z.object({
  text: text(500).min(1),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const ackSchema = z.object({ attachmentId: z.string().uuid() });

export const mappingCreateSchema = z.object({
  portal: z.enum(Object.keys(PORTALS)),
  pageKey: z.enum(PAGE_KEYS.map((p) => p.key)),
  mapping: z.record(z.string(), z.any()),
  notes: optText(1000),
  activate: z.boolean().optional(),
});

export const mappingUpdateSchema = z.object({
  status: z.enum(["draft", "active", "retired"]),
});

// ---- extension ------------------------------------------------------------
export const pairSchema = z.object({
  code: text(20).min(1),
  label: optText(80),
  extensionVersion: optText(20),
});

export const extEventSchema = z.object({
  kind: z.enum(["opened_portal", "filled", "attached", "submitted", "status"]),
  status: z.enum(STATUS_KEYS).optional(),
  efilingNo: optText(60),
  note: optText(1000),
  documentIds: z.array(z.string().uuid()).max(100).optional(),
  pageKey: optText(40),
});

export const statusSyncSchema = z.object({
  portal: z.enum(Object.keys(PORTALS)).default("ecourts"),
  rows: z
    .array(z.object({ efilingNo: text(60).min(1), portalStatus: text(300).min(1) }))
    .max(500),
});
