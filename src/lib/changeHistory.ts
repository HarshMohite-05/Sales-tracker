// Readable lines for the change log (AuditEvent rows), shown in Activity history next to calls,
// visits and follow-ups. Follow-up reschedules and completions are left out here: they are read
// from the follow-ups themselves, which keep every date.
import { formatINR, humanize, stageLabel } from './utils';

export interface ChangeLine {
  title: string;
  details: string[];
}

const ENTITY: Record<string, string> = {
  CLIENT: 'Client',
  ENQUIRY: 'Requirement',
  TASK: 'Follow-up',
  QUOTATION: 'Quotation',
  QUOTATION_VERSION: 'Quotation revision',
  ORDER: 'Order',
  ORDER_SPLIT: 'Order split',
  INVOICE: 'Invoice',
  RECEIPT: 'Payment',
  TARGET: 'Target',
  INCENTIVE_ENTRY: 'Incentive',
  INCENTIVE_RATE: 'Incentive rate',
  USER: 'Team member',
  SETTINGS: 'Setting',
};

const VERB: Record<string, string> = {
  CREATE: 'added',
  UPDATE: 'updated',
  DELETE: 'deleted (moved to Recycle Bin)',
  REASSIGN: 'reassigned',
  STAGE_CHANGE: 'moved',
  APPROVE: 'approved',
  REJECT: 'rejected',
  VERIFY: 'verified',
  RESCHEDULE: 'rescheduled',
  PAYOUT: 'paid',
  RESTORE: 'restored',
  PURGE: 'deleted for good',
};

const money = (v: unknown) => (v === undefined || v === null || v === '' ? '' : formatINR(Number(v)));
const date = (v: unknown) => {
  if (!v) return '';
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' });
};

/** One change-log row as a title and detail lines, or null when it is shown from another source. */
export function describeChange(event: { entityType: string; action: string; details: unknown }): ChangeLine | null {
  const d: any = event.details && typeof event.details === 'object' ? event.details : {};
  const { entityType, action } = event;
  const details: string[] = [];
  const add = (label: string, value: unknown) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') details.push(`${label}: ${value}`);
  };

  // Follow-ups and logged calls are shown from their own records, with every date
  if (entityType === 'TASK' && (action === 'RESCHEDULE' || action === 'UPDATE')) return null;
  if (entityType === 'ACTIVITY') return null;

  if (entityType === 'ENQUIRY') {
    const ref = d.enquiryNumber ? ` ${d.enquiryNumber}` : '';
    if (action === 'STAGE_CHANGE') {
      add('Reason', d.reason && d.reason !== 'Stage updated' ? d.reason : '');
      return { title: `Requirement${ref} moved ${stageLabel(d.from)} → ${stageLabel(d.to)}`, details };
    }
    if (action === 'CREATE') {
      add('Requirement', d.title);
      add('Approx. value', Number(d.estimatedValue) > 0 ? money(d.estimatedValue) : '');
      return { title: `Requirement${ref} added`, details };
    }
  }

  if (entityType === 'QUOTATION') {
    const ref = d.quotationNumber ? ` ${d.quotationNumber}` : '';
    if (action === 'CREATE') {
      add('Value', money(d.finalValue));
      return { title: `Quotation${ref} created`, details };
    }
    if (action === 'UPDATE' && d.revision !== undefined) {
      add('Value', money(d.finalValue));
      return { title: `Quotation revised to${ref}`, details };
    }
    if (action === 'UPDATE' && d.edited) {
      add('Value', money(d.finalValue));
      add('Number changed from', d.previousNumber);
      return { title: `Quotation${ref} edited`, details };
    }
    if (action === 'APPROVE' || action === 'REJECT') {
      add('Note', d.notes);
      return { title: `Quotation${ref} ${action === 'APPROVE' ? 'approved' : 'rejected'}`, details };
    }
  }

  if (entityType === 'ORDER') {
    const ref = d.orderNumber ? ` ${d.orderNumber}` : '';
    if (action === 'CREATE' && d.receiptId) {
      add('Amount', money(d.amount));
      add('Stage', d.paymentStage);
      add('Received on', date(d.receivedDate));
      add('Reference', d.reference);
      return { title: `Payment received on order${ref}`, details };
    }
    if (action === 'CREATE') {
      add('Value', money(d.grossValue));
      return { title: `Order${ref} confirmed${d.isDirectOrder ? ' (direct order)' : ''}`, details };
    }
    if (action === 'UPDATE') {
      if (d.receiptReversed) {
        add('Amount', money(d.amount));
        add('Reason', d.reason);
        return { title: `Payment reversed on order${ref}`, details };
      }
      if (d.receiptEdited) {
        add('Amount', money(d.after?.amount));
        add('Received on', date(d.after?.receivedDate));
        return { title: `Payment edited on order${ref}`, details };
      }
      if (d.deductionsChanged) {
        add('TDS', d.after?.tds);
        add('Retention', d.after?.retention);
        return { title: `TDS / retention changed on order${ref}`, details };
      }
      if (d.paymentStage && 'dueDate' in d) {
        add('Was', d.before?.dueDate ? `due ${date(d.before.dueDate)}` : 'not due');
        return {
          title: d.dueDate ? `${d.paymentStage} raised as due on ${date(d.dueDate)} · order${ref}` : `${d.paymentStage} set back to not due · order${ref}`,
          details,
        };
      }
      if (d.executionStep) {
        const status = d.status === 'DONE' ? 'done' : d.status === 'NOT_APPLICABLE' ? 'not needed' : 'pending again';
        add('Date', date(d.completedDate));
        return { title: `${d.executionStep} marked ${status} · order${ref}`, details };
      }
      if (d.executionStageAdded) return { title: `Execution step "${d.executionStageAdded}" added · order${ref}`, details };
      if (d.executionStageRemoved) return { title: `Execution step "${d.executionStageRemoved}" removed · order${ref}`, details };
      if (d.invoiceRaised) {
        add('Invoice date', date(d.invoiceDate));
        add('GST', d.gstPercent !== undefined ? `${d.gstPercent}%` : '');
        return { title: `Invoice raised at ${d.invoiceRaised} · order${ref}`, details };
      }
      if ('invoiceRemoved' in d) return { title: `Invoice removed · order${ref}`, details };
      if ('targetDeliveryTo' in d) {
        add('From', date(d.targetDeliveryFrom) || 'not set');
        add('To', date(d.targetDeliveryTo));
        add('Reason', d.reason);
        return { title: `Target completion date changed · order${ref}`, details };
      }
    }
  }

  if (entityType === 'CLIENT' && action === 'REASSIGN') {
    add('From', d.fromName || d.from);
    add('To', d.toName || d.to);
    return { title: `Client ${d.name || ''} reassigned`.replace(/\s+/g, ' ').trim(), details };
  }

  // Anything else: what it was, what happened, and its most telling detail
  const label = ENTITY[entityType] || humanize(entityType);
  const ref = ['label', 'name', 'code', 'title', 'enquiryNumber', 'orderNumber', 'quotationNumber', 'invoiceNumber', 'receiptNumber', 'taskNumber']
    .map((k) => d[k])
    .find((v) => typeof v === 'string' && v.trim());
  add('Amount', money(d.amount));
  add('Reason', typeof d.reason === 'string' ? d.reason : '');
  return { title: `${label}${ref ? ` ${ref}` : ''} ${VERB[action] || humanize(action).toLowerCase()}`, details };
}
