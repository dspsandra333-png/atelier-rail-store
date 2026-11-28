"use client";

import * as React from "react";
import { useStore } from "@/components/store-context";
import { mockExtrasRepo } from "@/lib/data/mock-repos";
import { SITE_CONFIG } from "@/lib/site-config";
import type { GrievanceTicket } from "@/types/store";

export function GrievanceForm() {
  const { supabaseLive } = useStore();
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [orderNumber, setOrderNumber] = React.useState("");
  const [subject, setSubject] = React.useState("");
  const [details, setDetails] = React.useState("");
  const [ticket, setTicket] = React.useState<GrievanceTicket | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!name.trim() || !email.trim() || !subject.trim() || !details.trim()) return;
    const payload = {
      name: name.trim(),
      email: email.trim(),
      orderNumber: orderNumber.trim() || undefined,
      subject: subject.trim(),
      details: details.trim(),
    };
    if (supabaseLive) {
      const res = await fetch("/api/extras", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "grievance", payload }),
      });
      const json = (await res.json()) as { ticket?: GrievanceTicket; error?: string };
      if (!res.ok || !json.ticket) {
        setErrorMsg(json.error ?? "Could not log complaint.");
        return;
      }
      setTicket(json.ticket);
      return;
    }
    const created = await mockExtrasRepo.createGrievance(payload);
    setTicket(created);
  };

  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-14 sm:px-6">
      <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
        Consumer Protection (E-Commerce) Rules
      </p>
      <h1 className="mt-2 text-3xl font-medium tracking-tight">Grievance Redressal</h1>
      <div className="mt-4 rounded-2xl border border-border bg-card p-5 text-xs leading-relaxed text-muted-foreground">
        <p>
          <strong className="text-foreground">Grievance Officer:</strong> {SITE_CONFIG.grievanceOfficerName}
        </p>
        <p>
          <strong className="text-foreground">Email:</strong> {SITE_CONFIG.grievanceEmail}
        </p>
        <p className="mt-1">
          Complaints are acknowledged within <strong>48 hours</strong> with a ticket number and copy, and resolved within <strong>one month</strong>.
        </p>
      </div>

      {ticket ? (
        <div className="mt-8 space-y-3 rounded-3xl border border-border bg-card p-6 text-xs">
          <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
            Complaint Copy &amp; Acknowledgement
          </p>
          <h2 className="text-xl font-medium text-foreground">Ticket {ticket.ticketNumber}</h2>
          <p>
            <strong>Subject:</strong> {ticket.subject}
          </p>
          <p>
            <strong>Details:</strong> {ticket.details}
          </p>
          <p className="text-muted-foreground">
            Resolution due by: {new Date(ticket.resolutionDueUtc).toLocaleDateString()}
          </p>
          <button
            type="button"
            onClick={() => setTicket(null)}
            className="mt-2 rounded-full border border-border px-4 py-2 font-medium"
          >
            Submit another complaint
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-8 space-y-4 rounded-3xl border border-border bg-card p-6 text-xs">
          {errorMsg && (
            <p className="text-xs text-destructive" role="alert">
              {errorMsg}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span>Your Name *</span>
              <input
                required
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-10 rounded-full border border-border bg-background px-4 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span>Email *</span>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-10 rounded-full border border-border bg-background px-4 text-sm"
              />
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span>Order Number (optional)</span>
              <input
                type="text"
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                className="h-10 rounded-full border border-border bg-background px-4 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span>Subject *</span>
              <input
                required
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="h-10 rounded-full border border-border bg-background px-4 text-sm"
              />
            </label>
          </div>
          <label className="flex flex-col gap-1">
            <span>Complaint Details *</span>
            <textarea
              required
              rows={4}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              className="rounded-2xl border border-border bg-background p-4 text-sm"
            />
          </label>
          <button
            type="submit"
            className="rounded-full bg-foreground px-6 py-2.5 font-medium text-background"
          >
            Submit &amp; Get Ticket Number
          </button>
        </form>
      )}
    </section>
  );
}

