// Support tickets raised from the Customer, Driver and Provider apps, and driver reviews for moderation.
// Server: backend/app/routers/app_data.py (support tickets) and backend/app/routers/reviews.py.

import { authed } from './afApiSession';

export type TicketStatus =
  | 'open' | 'in_progress' | 'escalated' | 'waiting_for_customer' | 'resolved' | 'closed' | 'reopened';

export interface TicketMessage {
  id: string;
  sender: string;
  fromCustomer: boolean;
  message: string;
  at: string;
}

export interface SupportTicket {
  id: string;
  number: string;
  subject: string;
  description: string;
  category: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  status: TicketStatus;
  bookingReference?: string | null;
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  assignedTo?: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string | null;
  closedAt?: string | null;
  messages: TicketMessage[];
}

export type TicketFilter = 'active' | 'done' | 'all' | 'mine';

export const TICKET_STATUS_LABEL: Record<TicketStatus, string> = {
  open: 'Open',
  in_progress: 'In progress',
  escalated: 'Escalated',
  waiting_for_customer: 'Waiting for customer',
  resolved: 'Resolved',
  closed: 'Closed',
  reopened: 'Reopened',
};

export async function listTickets(filter: TicketFilter): Promise<SupportTicket[]> {
  const q = filter === 'mine' ? '?mine=true&status=active' : filter === 'all' ? '' : `?status=${filter}`;
  return (await authed<{ tickets: SupportTicket[] }>('GET', `/api/v1/support-tickets${q}`)).tickets;
}

export const replyToTicket = (id: string, message: string) =>
  authed<SupportTicket>('POST', `/api/v1/me/support-tickets/${encodeURIComponent(id)}/messages`, { message });

export const updateTicket = (id: string, change: { status?: TicketStatus; assignToMe?: boolean; note?: string }) =>
  authed<SupportTicket>('PATCH', `/api/v1/support-tickets/${encodeURIComponent(id)}`, change);

export interface DriverReview {
  id: string;
  rating: number;
  tags: string[];
  comment?: string;
  createdAt: string;
  bookingId: string;
  bookingReference?: string;
  customerName?: string;
  driverId?: string;
  driverName?: string;
  hidden?: boolean;
  hiddenReason?: string;
}

export type ReviewFilter = 'all' | 'low' | 'comments' | 'hidden';

export async function listReviews(filter: ReviewFilter): Promise<DriverReview[]> {
  const q = { all: '', low: '&maxRating=2', comments: '&withComment=true', hidden: '&hidden=true' }[filter];
  return (await authed<{ reviews: DriverReview[] }>('GET', `/api/v1/reviews?limit=200${q}`)).reviews;
}

export const setReviewHidden = (id: string, hidden: boolean, reason?: string) =>
  authed<{ id: string; hidden: boolean }>('PUT', `/api/v1/reviews/${encodeURIComponent(id)}/hidden`, { hidden, reason });

export const REVIEW_TAG_LABEL: Record<string, string> = {
  ON_TIME: 'On time', SAFE_DRIVING: 'Safe driving', CARING_CREW: 'Caring crew', CLEAN_AMBULANCE: 'Clean ambulance',
  GOOD_COMMUNICATION: 'Good communication', KNEW_THE_ROUTE: 'Knew the route', LATE: 'Arrived late',
  ROUGH_DRIVING: 'Rough driving', RUDE_OR_UNHELPFUL: 'Rude or unhelpful', UNCLEAN_AMBULANCE: 'Unclean ambulance',
  POOR_COMMUNICATION: 'Poor communication',
};
