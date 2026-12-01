'use client';

import React, { useState } from 'react';
import { FileText, Pencil, Pin, Send } from 'lucide-react';
import { capitalizeFirst } from '@/lib/textFormat';
import { formatDateTime, stageLabel } from '@/lib/utils';

interface ClientNotesProps {
  clientId: string;
  clientAssignedToId?: string | null;
  notes: any[];
  enquiries: any[];
  quotations: any[];
  isDirector: boolean;
  currentUserId?: string | null; // a note's author can edit it; directors can edit any
  // Requirement whose notes to show first, e.g. opened from a requirement card
  focusEnquiryId?: string | null;
  onPosted: () => void;
}

/**
 * The requirement a note belongs to: notes on a requirement, or on its quotation. Null for general
 * (client-wide) notes.
 */
export function noteEnquiryId(note: any, quotations: any[]): string | null {
  if (note.entityType === 'ENQUIRY') return note.entityId;
  if (note.entityType === 'QUOTATION') return quotations.find((q) => q.id === note.entityId)?.enquiryId ?? null;
  return null;
}

/**
 * A client's notes: notes on each requirement first, then the client's one general note, which
 * anyone on the client can edit.
 */
export default function ClientNotes({
  clientId,
  clientAssignedToId,
  notes,
  enquiries,
  quotations,
  isDirector,
  currentUserId,
  focusEnquiryId,
  onPosted,
}: ClientNotesProps) {
  // Newest first; a client keeps one general note (older ones are folded in when it is next saved)
  const general = notes.filter((n) => n.entityType === 'CLIENT');
  const byEnquiry = new Map<string, any[]>();
  for (const n of notes) {
    const enquiryId = noteEnquiryId(n, quotations);
    if (enquiryId) byEnquiry.set(enquiryId, [...(byEnquiry.get(enquiryId) || []), n]);
  }
  // Requirements with notes, most recently noted first
  const noted = enquiries
    .filter((e) => byEnquiry.has(e.id))
    .sort((a, b) => new Date(byEnquiry.get(b.id)![0].createdAt).getTime() - new Date(byEnquiry.get(a.id)![0].createdAt).getTime());

  const [showFor, setShowFor] = useState<string>(focusEnquiryId && byEnquiry.has(focusEnquiryId) ? focusEnquiryId : 'ALL');
  const shown = showFor === 'ALL' ? noted : noted.filter((e) => e.id === showFor);

  return (
    <div className="space-y-5">
      <NoteComposer
        clientId={clientId}
        clientAssignedToId={clientAssignedToId}
        enquiries={enquiries}
        defaultEnquiryId={focusEnquiryId || null}
        isDirector={isDirector}
        onPosted={onPosted}
      />

      {/* Requirement-specific: grouped under each requirement */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
            <FileText className="h-4 w-4 text-sky-600" />
            Requirement notes
          </h3>
          {noted.length > 0 && (
            <select
              value={showFor}
              onChange={(e) => setShowFor(e.target.value)}
              className="border border-slate-300 rounded-lg px-2 py-1 text-xs bg-white"
              aria-label="Show notes for"
            >
              <option value="ALL">All requirements ({noted.length})</option>
              {noted.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.enquiryNumber} · {e.title} ({byEnquiry.get(e.id)!.length})
                </option>
              ))}
            </select>
          )}
        </div>
        {noted.length === 0 ? (
          <p className="text-xs text-slate-500">No notes on any requirement yet.</p>
        ) : (
          <div className="space-y-4">
            {shown.map((e) => (
              <div key={e.id} id={`notes-${e.id}`} className="scroll-mt-24 rounded-xl border border-slate-200 overflow-hidden">
                <div className="flex flex-wrap items-center gap-2 px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs">
                  <span className="text-[11px] font-bold tracking-wider text-sky-700">{e.enquiryNumber}</span>
                  <span className="font-semibold text-slate-800">{e.title}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      e.stage === 'WON'
                        ? 'bg-emerald-100 text-emerald-800'
                        : e.stage === 'LOST'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-sky-100 text-sky-800'
                    }`}
                  >
                    {stageLabel(e.stage)}
                  </span>
                  <span className="ml-auto text-[11px] text-slate-500">{byEnquiry.get(e.id)!.length} notes</span>
                </div>
                <div className="p-3 space-y-2">
                  {byEnquiry.get(e.id)!.map((n) => (
                    <EditableNote
                      key={n.id}
                      note={n}
                      canEdit={isDirector || (!!currentUserId && n.director?.id === currentUserId)}
                      onSaved={onPosted}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      {/* General: one note about the client as a whole, editable by anyone on the client */}
      <GeneralNote clientId={clientId} clientAssignedToId={clientAssignedToId} notes={general} onSaved={onPosted} />
    </div>
  );
}

export function NoteItem({ note, tone, compact = false }: { note: any; tone: 'amber' | 'sky'; compact?: boolean }) {
  const style = tone === 'amber' ? 'bg-amber-50/70 border-amber-200' : 'bg-sky-50/50 border-sky-100';
  return (
    <div className={`${compact ? 'p-2' : 'p-3'} border rounded-xl text-xs ${style}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 text-[11px] text-slate-500">
        <span>
          <strong className="text-slate-700">{note.director?.name}</strong>
          {note.targetSalesperson?.name && note.targetSalesperson.id !== note.director?.id && <> → {note.targetSalesperson.name}</>}
          {note.entityType === 'QUOTATION' && <> · on the quotation</>}
        </span>
        <span>
          {formatDateTime(note.createdAt)}
          {note.editedAt && (
            <> · edited {formatDateTime(note.editedAt)}{note.editedByName ? ` by ${note.editedByName}` : ''}</>
          )}
        </span>
      </div>
      <p className={`text-slate-800 mt-1 whitespace-pre-line ${compact ? 'line-clamp-2' : ''}`}>{note.instruction}</p>
    </div>
  );
}

// A requirement note with Edit for its author (and directors)
function EditableNote({ note, canEdit, onSaved }: { note: any; canEdit: boolean; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(note.instruction);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    if (!text.trim()) return setError('Write the note');
    setSaving(true);
    try {
      const res = await fetch('/api/comments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: note.id, instruction: text.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save the note');
      setEditing(false);
      onSaved();
    } catch (err: any) {
      setError(err.message);
    }
    setSaving(false);
  }

  if (!editing) {
    return (
      <div className="relative group/note">
        <NoteItem note={note} tone="sky" />
        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setText(note.instruction);
              setEditing(true);
            }}
            className="absolute bottom-2 right-3 flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:text-sky-900"
          >
            <Pencil className="h-3 w-3" />
            Edit
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/50 p-3 text-xs">
      <textarea
        rows={3}
        value={text}
        onChange={(e) => setText(capitalizeFirst(e.target.value))}
        className="w-full border border-slate-300 rounded-xl px-3 py-2 bg-white focus:ring-2 focus:ring-sky-500"
        autoFocus
      />
      {error && <p className="font-semibold text-rose-700">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setEditing(false)} className="px-3 py-1.5 font-semibold text-slate-600 hover:text-slate-800">
          Cancel
        </button>
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="bg-navy-900 hover:bg-navy-800 text-white px-4 py-1.5 rounded-xl font-semibold disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save'}
        </button>
      </div>
    </div>
  );
}

// Add a note to one requirement (the client's general note is edited in its own box)
function NoteComposer({
  enquiries,
  defaultEnquiryId,
  isDirector,
  onPosted,
}: {
  clientId: string;
  clientAssignedToId?: string | null;
  enquiries: any[];
  defaultEnquiryId: string | null;
  isDirector: boolean;
  onPosted: () => void;
}) {
  const [enquiryId, setEnquiryId] = useState(defaultEnquiryId || enquiries[0]?.id || '');
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enquiry = enquiries.find((e) => e.id === enquiryId);

  if (enquiries.length === 0) return null;

  async function post(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!text.trim()) return setError('Write the note');
    if (!enquiry) return setError('Choose the requirement');
    setSaving(true);
    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entityType: 'ENQUIRY', entityId: enquiry.id, instruction: text.trim(), targetSalespersonId: enquiry.assignedToId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not post the note');
      setText('');
      onPosted();
    } catch (err: any) {
      setError(err.message);
    }
    setSaving(false);
  }

  return (
    <form onSubmit={post} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
      <h3 className="font-bold text-sm text-slate-900">Add a requirement note</h3>
      <select
        value={enquiryId}
        onChange={(e) => setEnquiryId(e.target.value)}
        className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
        aria-label="Requirement"
      >
        {enquiries.map((e) => (
          <option key={e.id} value={e.id}>
            {e.enquiryNumber} · {e.title} · {stageLabel(e.stage)}
          </option>
        ))}
      </select>
      <textarea
        rows={3}
        value={text}
        onChange={(e) => setText(capitalizeFirst(e.target.value))}
        placeholder={`A note for ${enquiry ? `${enquiry.enquiryNumber} ${enquiry.title}` : 'this requirement'}`}
        className="w-full border border-slate-300 rounded-xl px-3 py-2 focus:ring-2 focus:ring-sky-500"
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-slate-500">
          Shown under this requirement, and on its card.
          {isDirector && ' The salesperson responsible is notified.'}
        </p>
        <button
          type="submit"
          disabled={saving}
          className="bg-navy-900 hover:bg-navy-800 text-white px-4 py-2 rounded-xl font-semibold shadow-sm flex items-center gap-1.5 disabled:opacity-60"
        >
          <Send className="h-3.5 w-3.5" />
          {saving ? 'Posting...' : 'Post note'}
        </button>
      </div>
      {error && <p className="font-semibold text-rose-700">{error}</p>}
    </form>
  );
}

// The client's one general note: shown, and edited in place
function GeneralNote({
  clientId,
  clientAssignedToId,
  notes,
  onSaved,
}: {
  clientId: string;
  clientAssignedToId?: string | null;
  notes: any[]; // general notes, newest first (normally just one)
  onSaved: () => void;
}) {
  const note = notes[0];
  // Older clients may still have several general notes: editing shows all of them, saved as one
  const fullText = notes.map((n) => n.instruction).join('\n\n');
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(fullText);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    if (!text.trim()) return setError('Write the note');
    setSaving(true);
    try {
      const res = await fetch('/api/comments', {
        method: note ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          note
            ? { id: note.id, instruction: text.trim() }
            : { entityType: 'CLIENT', entityId: clientId, instruction: text.trim(), targetSalespersonId: clientAssignedToId }
        ),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save the note');
      setEditing(false);
      onSaved();
    } catch (err: any) {
      setError(err.message);
    }
    setSaving(false);
  }

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
          <Pin className="h-4 w-4 text-amber-600" />
          General note
          <span className="font-normal text-slate-500">· about this client</span>
        </h3>
        {!editing && (
          <button
            type="button"
            onClick={() => {
              setText(fullText);
              setEditing(true);
            }}
            className="flex items-center gap-1 font-semibold text-sky-700 hover:text-sky-900"
          >
            <Pencil className="h-3.5 w-3.5" />
            {note ? 'Edit' : 'Add general note'}
          </button>
        )}
      </div>
      {editing ? (
        <div className="space-y-2">
          <textarea
            rows={4}
            value={text}
            onChange={(e) => setText(capitalizeFirst(e.target.value))}
            placeholder="About the client as a whole, e.g. payment habits, key contact, standing instructions"
            className="w-full border border-slate-300 rounded-xl px-3 py-2 focus:ring-2 focus:ring-sky-500"
            autoFocus
          />
          {notes.length > 1 && (
            <p className="text-[11px] text-amber-700">This client had {notes.length} general notes; they are combined into one when you save.</p>
          )}
          {error && <p className="font-semibold text-rose-700">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(false)} className="px-3 py-1.5 font-semibold text-slate-600 hover:text-slate-800">
              Cancel
            </button>
            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="bg-navy-900 hover:bg-navy-800 text-white px-4 py-1.5 rounded-xl font-semibold disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      ) : note ? (
        <NoteItem note={note} tone="amber" />
      ) : (
        <p className="text-slate-500">No general note yet.</p>
      )}
    </section>
  );
}
