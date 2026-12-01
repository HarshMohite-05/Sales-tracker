'use client';

import React from 'react';

interface DateTimeInputProps {
  id?: string;
  // 'YYYY-MM-DDTHH:mm' (as a datetime-local field gives), or '' when no date is picked
  value: string;
  onChange: (value: string) => void;
  // Time used when only a date is picked, so the value is never half filled in
  defaultTime?: string;
  className?: string; // applied to both boxes
  required?: boolean;
  label?: string; // accessible name prefix, e.g. "New"
}

/**
 * Date and time as two boxes. A single date-and-time box stays empty until both parts are set, so
 * people who pick only the date think nothing happened; here picking the date is enough.
 */
export default function DateTimeInput({ id, value, onChange, defaultTime = '10:00', className = '', required, label }: DateTimeInputProps) {
  const [date = '', time = ''] = value ? value.split('T') : [];
  const shown = time.slice(0, 5);

  return (
    <div className="flex flex-1 gap-1.5 min-w-0">
      <input
        id={id}
        type="date"
        aria-label={label ? `${label} date` : 'Date'}
        value={date}
        onChange={(e) => onChange(e.target.value ? `${e.target.value}T${shown || defaultTime}` : '')}
        className={`min-w-0 flex-1 ${className}`}
        required={required}
      />
      <input
        type="time"
        aria-label={label ? `${label} time` : 'Time'}
        value={shown}
        disabled={!date}
        onChange={(e) => date && onChange(`${date}T${e.target.value || defaultTime}`)}
        className={`w-28 shrink-0 disabled:opacity-50 ${className}`}
        required={required}
      />
    </div>
  );
}
