import { NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import { requireAuth } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { errorResponse } from '@/lib/apiErrors';
import { describeChange } from '@/lib/changeHistory';
import { formatDateTime, humanize } from '@/lib/utils';

// How far back each source is read; the merged list is cut to MAX_ROWS, newest first
const PER_SOURCE = 1000;
const MAX_ROWS = 2000;

export type HistoryKind = 'CALL' | 'FOLLOW_UP' | 'RESCHEDULE' | 'DONE' | 'CHANGE';

interface HistoryRow {
  id: string;
  kind: HistoryKind;
  at: Date;
  by: string;
  clientId: string | null;
  clientName: string;
  title: string;
  details: string[];
}

// Changes only directors see (team, settings, targets and incentives)
const DIRECTOR_ONLY = ['USER', 'SETTINGS', 'TARGET', 'INCENTIVE_ENTRY', 'INCENTIVE_RATE', 'SYSTEM'];

/**
 * Everything that happened, newest first: calls and visits logged, follow-ups set, every reschedule
 * (from which date to which), follow-ups done, and every other change in the change log (requirements,
 * quotations, orders, payments, ...). Salespeople see their own clients and their own changes.
 */
export async function GET() {
  try {
    const user = await requireAuth();
    const own = user.role === Role.SALESPERSON;

    const myClients = own
      ? await prisma.client.findMany({ where: { assignedToId: user.id }, select: { id: true } }).then((r) => r.map((c) => c.id))
      : [];

    const [activities, tasks, reschedules] = await Promise.all([
      prisma.activity.findMany({
        where: own ? { salespersonId: user.id } : {},
        include: {
          client: { select: { id: true, name: true } },
          enquiry: { select: { enquiryNumber: true, title: true } },
          contact: { select: { name: true, mobile: true } },
          salesperson: { select: { name: true } },
        },
        orderBy: { activityDate: 'desc' },
        take: PER_SOURCE,
      }),
      prisma.task.findMany({
        where: own ? { assignedSalespersonId: user.id } : {},
        include: {
          client: { select: { id: true, name: true } },
          enquiry: { select: { enquiryNumber: true, title: true } },
          assignedSalesperson: { select: { name: true } },
          createdBy: { select: { name: true } },
          rescheduleHistory: { select: { previousDueDateTime: true }, orderBy: { createdAt: 'asc' }, take: 1 },
        },
        orderBy: { createdAt: 'desc' },
        take: PER_SOURCE,
      }),
      prisma.taskRescheduleHistory.findMany({
        where: own ? { task: { assignedSalespersonId: user.id } } : {},
        include: {
          rescheduledBy: { select: { name: true } },
          task: {
            select: {
              id: true,
              description: true,
              client: { select: { id: true, name: true } },
              enquiry: { select: { enquiryNumber: true, title: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: PER_SOURCE,
      }),
    ]);

    // Change log: a salesperson's own changes and changes on their clients' records
    let auditWhere: any = { entityType: { notIn: ['ACTIVITY'] } };
    if (own) {
      const [enquiries, quotations, orders] = await Promise.all([
        prisma.enquiry.findMany({ where: { clientId: { in: myClients } }, select: { id: true } }),
        prisma.quotation.findMany({ where: { clientId: { in: myClients } }, select: { id: true } }),
        prisma.order.findMany({ where: { clientId: { in: myClients } }, select: { id: true } }),
      ]);
      const ids = [...myClients, ...enquiries.map((e) => e.id), ...quotations.map((q) => q.id), ...orders.map((o) => o.id)];
      auditWhere = {
        AND: [auditWhere, { entityType: { notIn: DIRECTOR_ONLY } }, { OR: [{ actorId: user.id }, { entityId: { in: ids } }] }],
      };
    }
    const events = await prisma.auditEvent.findMany({
      where: auditWhere,
      include: { actor: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: PER_SOURCE,
    });

    // Which client each change belongs to, where the record still exists
    const idsOf = (type: string) => events.filter((e) => e.entityType === type).map((e) => e.entityId);
    const versionQuotationIds = events
      .filter((e) => e.entityType === 'QUOTATION_VERSION')
      .map((e) => (e.details as any)?.quotationId)
      .filter(Boolean);
    const reassignUserIds = events
      .filter((e) => e.action === 'REASSIGN')
      .flatMap((e) => [(e.details as any)?.previousAssignedId, (e.details as any)?.newAssignedId])
      .filter(Boolean);
    const [clients, enquiries, quotations, orders, invoices, receipts, people] = await Promise.all([
      prisma.client.findMany({ where: { id: { in: idsOf('CLIENT') } }, select: { id: true, name: true } }),
      prisma.enquiry.findMany({ where: { id: { in: idsOf('ENQUIRY') } }, select: { id: true, enquiryNumber: true, client: { select: { id: true, name: true } } } }),
      prisma.quotation.findMany({ where: { id: { in: [...idsOf('QUOTATION'), ...versionQuotationIds] } }, select: { id: true, client: { select: { id: true, name: true } } } }),
      prisma.order.findMany({ where: { id: { in: idsOf('ORDER') } }, select: { id: true, client: { select: { id: true, name: true } } } }),
      prisma.invoice.findMany({ where: { id: { in: idsOf('INVOICE') } }, select: { id: true, client: { select: { id: true, name: true } } } }),
      prisma.receipt.findMany({ where: { id: { in: idsOf('RECEIPT') } }, select: { id: true, client: { select: { id: true, name: true } } } }),
      prisma.user.findMany({ where: { id: { in: reassignUserIds } }, select: { id: true, name: true } }),
    ]);
    const clientOf = new Map<string, { id: string; name: string }>([
      ...clients.map((c) => [c.id, c] as const),
      ...[...enquiries, ...quotations, ...orders, ...invoices, ...receipts].map((r) => [r.id, r.client] as const),
    ]);
    const enquiryNumber = new Map(enquiries.map((e) => [e.id, e.enquiryNumber]));
    const personName = new Map(people.map((p) => [p.id, p.name]));

    const requirement = (e: { enquiryNumber: string; title: string } | null) => (e ? `${e.enquiryNumber} · ${e.title}` : '');
    const rows: HistoryRow[] = [];

    for (const a of activities) {
      rows.push({
        id: `a-${a.id}`,
        kind: 'CALL',
        at: a.activityDate,
        by: a.salesperson.name,
        clientId: a.client.id,
        clientName: a.client.name,
        title: `${humanize(a.activityType)} · ${a.outcome}`,
        details: [
          requirement(a.enquiry) && `Requirement: ${requirement(a.enquiry)}`,
          a.contact && `With: ${a.contact.name}${a.contact.mobile && a.contact.mobile !== 'N/A' ? ` (${a.contact.mobile})` : ''}`,
          `Discussion type: ${humanize(a.discussionType)}`,
          `Main discussion points: ${a.keyPoints}`,
          a.remarks ? `Remarks: ${a.remarks}` : '',
          a.nextAction ? `Next: ${a.nextAction}${a.nextActionDate ? ` · ${formatDateTime(a.nextActionDate)}` : ''}` : '',
        ].filter(Boolean) as string[],
      });
    }

    for (const t of tasks) {
      const original = t.rescheduleHistory[0]?.previousDueDateTime;
      rows.push({
        id: `t-${t.id}`,
        kind: 'FOLLOW_UP',
        at: t.createdAt,
        by: t.createdBy.name,
        clientId: t.client.id,
        clientName: t.client.name,
        title: `Follow-up set: ${t.description}`,
        details: [
          `Due: ${formatDateTime(original || t.dueDateTime)}`,
          `Type: ${humanize(t.actionType)}`,
          `For: ${t.assignedSalesperson.name}`,
          requirement(t.enquiry) && `Requirement: ${requirement(t.enquiry)}`,
        ].filter(Boolean) as string[],
      });
      if (t.status === 'COMPLETED' && t.completedAt) {
        rows.push({
          id: `d-${t.id}`,
          kind: 'DONE',
          at: t.completedAt,
          by: t.assignedSalesperson.name,
          clientId: t.client.id,
          clientName: t.client.name,
          title: `Follow-up done: ${t.description}`,
          details: [
            t.completionOutcome ? `Outcome: ${t.completionOutcome}` : '',
            `Was due: ${formatDateTime(t.dueDateTime)}`,
            original ? `Original date: ${formatDateTime(original)}` : '',
            requirement(t.enquiry) && `Requirement: ${requirement(t.enquiry)}`,
          ].filter(Boolean) as string[],
        });
      }
      if (t.status === 'CANCELLED') {
        rows.push({
          id: `x-${t.id}`,
          kind: 'DONE',
          at: t.updatedAt,
          by: t.assignedSalesperson.name,
          clientId: t.client.id,
          clientName: t.client.name,
          title: `Follow-up cancelled: ${t.description}`,
          details: [`Was due: ${formatDateTime(t.dueDateTime)}`].filter(Boolean),
        });
      }
    }

    for (const r of reschedules) {
      rows.push({
        id: `r-${r.id}`,
        kind: 'RESCHEDULE',
        at: r.createdAt,
        by: r.rescheduledBy.name,
        clientId: r.task.client.id,
        clientName: r.task.client.name,
        title: `Follow-up rescheduled: ${r.task.description}`,
        details: [
          `From: ${formatDateTime(r.previousDueDateTime)}`,
          `To: ${formatDateTime(r.newDueDateTime)}`,
          r.reason && r.reason !== 'Rescheduled' ? `Reason: ${r.reason}` : '',
          requirement(r.task.enquiry) && `Requirement: ${requirement(r.task.enquiry)}`,
        ].filter(Boolean) as string[],
      });
    }

    for (const e of events) {
      const details: any = e.details && typeof e.details === 'object' ? { ...(e.details as any) } : {};
      if (e.entityType === 'ENQUIRY' && !details.enquiryNumber) details.enquiryNumber = enquiryNumber.get(e.entityId);
      if (e.action === 'REASSIGN') {
        details.fromName = personName.get(details.previousAssignedId);
        details.toName = personName.get(details.newAssignedId);
      }
      const line = describeChange({ entityType: e.entityType, action: e.action, details });
      if (!line) continue;
      const client =
        clientOf.get(e.entityId) || (e.entityType === 'QUOTATION_VERSION' ? clientOf.get(details.quotationId) : undefined) || null;
      rows.push({
        id: `e-${e.id}`,
        kind: 'CHANGE',
        at: e.createdAt,
        by: e.actor.name,
        clientId: client?.id ?? null,
        clientName: client?.name ?? (e.entityType === 'CLIENT' ? details.name || '' : ''),
        title: line.title,
        details: line.details,
      });
    }

    rows.sort((a, b) => b.at.getTime() - a.at.getTime());
    return NextResponse.json({ history: rows.slice(0, MAX_ROWS) });
  } catch (error: any) {
    return errorResponse(error);
  }
}
