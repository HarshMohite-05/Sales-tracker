import { describe, expect, it } from 'vitest';
import { formatPaymentStages, isFixedPayment, parsePaymentStages } from '@/lib/quotation';
import { FULL_PAYMENT_STEP, fixedPaymentTerms, paymentStageDueDate, paymentStepName } from '@/lib/executionSteps';
import { capitalizeFirst, capitalizeWords, mobileError, mobileInput } from '@/lib/textFormat';

describe('partial fixed payment terms', () => {
  it('saves parts that add up to 100%, each with its own days', () => {
    const result = parsePaymentStages([
      { percent: 50, creditDays: 30 },
      { percent: 50, creditDays: 60 },
    ]);
    expect(result).toEqual({
      stages: [
        { percent: 50, description: 'Payment after 30 days', creditDays: 30 },
        { percent: 50, description: 'Payment after 60 days', creditDays: 60 },
      ],
    });
    if ('stages' in result) {
      expect(isFixedPayment(result.stages)).toBe(true);
      expect(formatPaymentStages(result.stages)).toBe('50% Payment after 30 days, 50% Payment after 60 days');
    }
  });

  it('rejects parts that do not reach 100% or repeat the days', () => {
    expect(parsePaymentStages([{ percent: 40, creditDays: 30 }, { percent: 50, creditDays: 60 }])).toHaveProperty('error');
    expect(parsePaymentStages([{ percent: 50, creditDays: 30 }, { percent: 50, creditDays: 30 }])).toHaveProperty('error');
  });

  it('keeps a full fixed payment as before', () => {
    expect(parsePaymentStages([{ percent: 100, creditDays: 45 }])).toEqual({
      stages: [{ percent: 100, description: 'Full payment after 45 days', creditDays: 45 }],
    });
  });

  it('raises every part from the one Delivery & Invoice Raised row, each after its own days', () => {
    const parts = [
      { percent: 50, description: 'Payment after 30 days' },
      { percent: 50, description: 'Payment after 60 days' },
    ];
    expect(parts.map(paymentStepName)).toEqual([FULL_PAYMENT_STEP, FULL_PAYMENT_STEP]);
    expect(fixedPaymentTerms('Payment after 60 days')).toEqual({ days: 60 });
    const steps = [{ name: FULL_PAYMENT_STEP, status: 'DONE', completedDate: '2026-01-01T00:00:00.000Z' }];
    expect(paymentStageDueDate(parts[0], steps)?.toISOString().slice(0, 10)).toBe('2026-01-31');
    expect(paymentStageDueDate(parts[1], steps)?.toISOString().slice(0, 10)).toBe('2026-03-02');
  });
});

describe('typing helpers', () => {
  it('capitalises names word by word and keeps capitals typed', () => {
    expect(capitalizeWords('cipla labs, pune')).toBe('Cipla Labs, Pune');
    expect(capitalizeWords('NGPL midc area')).toBe('NGPL Midc Area');
    expect(capitalizeFirst('client wants a demo')).toBe('Client wants a demo');
  });

  it('takes a mobile number as exactly 10 digits', () => {
    expect(mobileInput('+91 98930-11223')).toBe('9893011223');
    expect(mobileInput('09893011223')).toBe('9893011223');
    expect(mobileError('9893011223')).toBeNull();
    expect(mobileError('98930112')).not.toBeNull();
  });
});
