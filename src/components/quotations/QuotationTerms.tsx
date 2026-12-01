'use client';

import React from 'react';
import { formatINR } from '@/lib/utils';
import {
  QuotationTermKey,
  amountInWords,
  changedTerms,
  formatQuotationNumber,
  transportationLabel,
  versionTerms,
  gstPercentOf,
} from '@/lib/quotation';

interface QuotationTermsProps {
  quotation: any; // with versions included
  versionNumber?: number; // defaults to the current version
  afterProduct?: React.ReactNode; // shown between the product and the amount, e.g. the requirement's notes
}

/**
 * A quotation version's product, amount, payment terms, transportation and remark.
 * Whatever changed from the previous revision is shown in bold.
 */
export default function QuotationTerms({ quotation, versionNumber = quotation.currentVersionNumber, afterProduct }: QuotationTermsProps) {
  const versions: any[] = quotation.versions || [];
  const version = versions.find((v) => v.versionNumber === versionNumber) || quotation;
  // Nearest earlier version, in case a revision in between was deleted
  const previous = versions
    .filter((v) => v.versionNumber < versionNumber)
    .sort((a, b) => b.versionNumber - a.versionNumber)[0];
  const terms = versionTerms(version);
  const changed = changedTerms(version, previous);

  // Changed from the previous revision: bold and highlighted
  const HIGHLIGHT = 'font-bold text-slate-900 bg-amber-100 rounded px-1';
  const weight = (key: QuotationTermKey) => (changed.has(key) ? HIGHLIGHT : 'font-normal');
  // The price before GST, the GST and the total are compared one by one
  const priceOf = (v: any) => (Number(v?.finalValue) || 0) - (Number(v?.taxAmount) || 0);
  const differs = (a: number, b: number) => Math.abs(a - b) >= 0.005;
  const priceChanged = !!previous && differs(priceOf(version), priceOf(previous));
  const gstChanged =
    !!previous && (differs(Number(version.taxAmount) || 0, Number(previous.taxAmount) || 0) || differs(gstPercentOf(version), gstPercentOf(previous)));
  const totalChanged = changed.has('amount');
  const mark = (on: boolean) => (on ? HIGHLIGHT : '');

  return (
    <div className="space-y-0.5 text-slate-600">
      {terms.product && <p className={weight('product')}>{terms.product}</p>}
      {afterProduct}
      <p>
        {Number(version.taxAmount) > 0 && (
          <span className="text-slate-500">
            <span className={mark(priceChanged)}>{formatINR(terms.amount - Number(version.taxAmount))}</span> +{' '}
            <span className={mark(gstChanged)}>
              GST {gstPercentOf(version)}% {formatINR(version.taxAmount)}
            </span>{' '}
            ={' '}
          </span>
        )}
        <span className={mark(totalChanged)}>{formatINR(terms.amount)}</span>
        <span className={`italic ${totalChanged ? 'font-semibold text-slate-800' : ''}`}> · {amountInWords(terms.amount)}</span>
      </p>
      {(terms.paymentTerms || terms.transportation || terms.remarks) && (
        <p className="text-[11px]">
          {terms.paymentTerms && <span className={weight('paymentTerms')}>Payment: {terms.paymentTerms}</span>}
          {terms.paymentTerms && terms.transportation && ' | '}
          {terms.transportation && (
            <span className={weight('transportation')}>Transport: {transportationLabel(terms.transportation)}</span>
          )}
          {(terms.paymentTerms || terms.transportation) && terms.remarks && ' | '}
          {terms.remarks && <span className={weight('remarks')}>Remark: {terms.remarks}</span>}
        </p>
      )}
      {previous && (
        <p className="text-[10px] text-slate-500">
          {changed.size > 0
            ? `Highlighted = changed from ${formatQuotationNumber(quotation.quotationNumber, previous.versionNumber)}`
            : `No changes from ${formatQuotationNumber(quotation.quotationNumber, previous.versionNumber)}`}
        </p>
      )}
    </div>
  );
}
