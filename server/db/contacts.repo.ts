import crypto from "crypto";
import { ObjectId } from "mongodb";
import { getCollections } from "./client";
import type {
  ContactCategory,
  ContactPriority,
  ContactTicketSummary
} from "../../shared/types";

export interface CreateContactInput {
  userId?: string | null;
  fullName: string;
  email: string;
  category: ContactCategory;
  priority: ContactPriority;
  subject: string;
  message: string;
  pageSource?: string;
}

function generateTicketId(): string {
  const token = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `QR-${token}`;
}

export async function createContactRepo(
  input: CreateContactInput
): Promise<ContactTicketSummary> {
  const { contacts } = await getCollections();
  const now = new Date();
  const ticketId = generateTicketId();

  const normalizedUserId =
    input.userId && ObjectId.isValid(input.userId) ? new ObjectId(input.userId) : null;

  const doc = {
    ticketId,
    userId: normalizedUserId,
    fullName: String(input.fullName || "").trim().slice(0, 100),
    email: String(input.email || "").trim().toLowerCase().slice(0, 160),
    category: input.category,
    priority: input.priority,
    subject: String(input.subject || "").trim().slice(0, 160),
    message: String(input.message || "").trim().slice(0, 4000),
    pageSource: String(input.pageSource || "/contact").trim().slice(0, 120) || "/contact",
    status: "open" as const,
    createdAt: now,
    updatedAt: now
  };

  const result = await contacts.insertOne(doc);

  return {
    id: String(result.insertedId),
    ticketId: doc.ticketId,
    fullName: doc.fullName,
    email: doc.email,
    category: doc.category,
    priority: doc.priority,
    subject: doc.subject,
    status: doc.status,
    createdAt: doc.createdAt
  };
}
