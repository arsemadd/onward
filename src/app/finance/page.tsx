"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAppUI } from "@/components/AppUI";
import { useDB } from "@/components/StoreProvider";
import { Button, Card, Empty, Input, Label, PageHeader, Select, Stat, Textarea } from "@/components/ui";
import {
  buildInvoiceDocument,
  currentMonth,
  emptyBilling,
  entryAmount,
  formatMoneyMark,
  hoursLabel,
  monthBounds,
  sortEntries,
} from "@/lib/billing";
import { addDays, nowIso, todayStr, uid } from "@/lib/dates";
import type { BillingProfile, TimeEntry, WorkInvoice, WorkProject } from "@/lib/types";

const CURRENCIES = ["EUR", "USD", "GBP", "ETB"];

export default function FinancePage() {
  const { db, upsert, remove, updateSettings } = useDB();
  const { toast } = useAppUI();
  const router = useRouter();
  const projects = db.workProjects;
  const [projectId, setProjectId] = useState(projects[0]?.id || "");
  const [month, setMonth] = useState(currentMonth());
  const project = projects.find((item) => item.id === projectId) || null;
  const { start, end } = monthBounds(month);
  const billing = { ...emptyBilling(), ...db.settings.billing };

  const monthEntries = useMemo(() => {
    return sortEntries(
      db.timeEntries.filter(
        (entry) => (!projectId || entry.projectId === projectId) && entry.workedOn >= start && entry.workedOn <= end,
      ),
    );
  }, [db.timeEntries, projectId, start, end]);

  const running = useMemo(() => {
    if (!projectId) return [];
    const ordered = sortEntries(db.timeEntries.filter((entry) => entry.projectId === projectId));
    const totals = ordered.reduce<{ hours: number; amount: number; byId: Record<string, { hours: number; amount: number }> }>(
      (acc, entry) => {
        const hours = acc.hours + entry.hours;
        const amount = acc.amount + entry.amount;
        return { hours, amount, byId: { ...acc.byId, [entry.id]: { hours, amount } } };
      },
      { hours: 0, amount: 0, byId: {} },
    );
    return ordered
      .filter((entry) => entry.workedOn >= start && entry.workedOn <= end)
      .map((entry) => ({
        entry,
        hours: totals.byId[entry.id]?.hours || entry.hours,
        amount: totals.byId[entry.id]?.amount || entry.amount,
      }));
  }, [db.timeEntries, projectId, start, end]);

  const periodHours = monthEntries.reduce((sum, entry) => sum + entry.hours, 0);
  const periodAmount = monthEntries.reduce((sum, entry) => sum + entry.amount, 0);
  const unbilled = monthEntries.filter((entry) => !entry.invoiceId);
  const unbilledHours = unbilled.reduce((sum, entry) => sum + entry.hours, 0);
  const unbilledAmount = unbilled.reduce((sum, entry) => sum + entry.amount, 0);
  const projectUnbilled = db.timeEntries.filter((entry) => entry.projectId === projectId && !entry.invoiceId);
  const issued = db.workInvoices.filter(
    (invoice) => invoice.status !== "void" && (!projectId || invoice.projectId === projectId),
  );
  const invoiced = issued.reduce((sum, invoice) => sum + invoice.amount, 0);
  const paid = issued.filter((invoice) => invoice.status === "paid").reduce((sum, invoice) => sum + invoice.amount, 0);
  const currency = project?.currency || projects[0]?.currency || "EUR";

  const earnings = projects.map((item) => {
    const rows = db.timeEntries.filter(
      (entry) => entry.projectId === item.id && entry.workedOn >= start && entry.workedOn <= end,
    );
    return {
      project: item,
      hours: rows.reduce((sum, entry) => sum + entry.hours, 0),
      amount: rows.reduce((sum, entry) => sum + entry.amount, 0),
      unbilled: rows.filter((entry) => !entry.invoiceId).reduce((sum, entry) => sum + entry.amount, 0),
    };
  });

  async function addProject(form: FormData) {
    const name = String(form.get("name") || "").trim();
    const clientName = String(form.get("clientName") || "").trim();
    if (!name || !clientName) {
      toast("Project and client names are required");
      return;
    }
    const created: WorkProject = {
      id: uid(),
      name,
      clientName,
      currency: String(form.get("currency") || "EUR"),
      hourlyRate: 0,
      serviceTitle: "QA & Product management Services",
      createdAt: nowIso(),
    };
    await upsert("workProjects", created);
    setProjectId(created.id);
    toast("Project added");
  }

  async function saveProject(patch: Partial<WorkProject>) {
    if (!project) return;
    await upsert("workProjects", { ...project, ...patch });
    toast("Project saved");
  }

  async function logTime(form: FormData, kind: "day" | "total") {
    if (!project) return;
    if (!(project.hourlyRate > 0)) {
      toast("Set the hourly rate first");
      return;
    }
    const hours = Number(form.get("hours"));
    const workedOn = String(form.get("workedOn") || "");
    if (!workedOn || !(hours > 0)) {
      toast("Enter a date and hours");
      return;
    }
    const entry: TimeEntry = {
      id: uid(),
      projectId: project.id,
      workedOn,
      hours,
      description: String(form.get("description") || "").trim() || undefined,
      rate: project.hourlyRate,
      amount: entryAmount(hours, project.hourlyRate),
      kind,
      createdAt: nowIso(),
    };
    await upsert("timeEntries", entry);
    toast(kind === "total" ? "Total added. Later days continue from here." : "Time logged");
  }

  async function generateInvoice(form: FormData) {
    if (!project) return;
    const includeAll = form.get("includeAll") === "1";
    const rows = db.timeEntries.filter((entry) => {
      if (entry.projectId !== project.id || entry.invoiceId) return false;
      if (includeAll) return true;
      return entry.workedOn >= start && entry.workedOn <= end;
    });
    if (!rows.length) {
      toast("No unbilled time in this period");
      return;
    }
    const hours = rows.reduce((sum, entry) => sum + entry.hours, 0);
    const amount = rows.reduce((sum, entry) => sum + entry.amount, 0);
    const nextNumber = billing.nextInvoiceNumber || 1;
    const invoiceNumber = `#${nextNumber}`;
    const issueDate = String(form.get("issueDate") || todayStr());
    const dueDate = String(form.get("dueDate") || addDays(todayStr(), 14));
    const document = buildInvoiceDocument({
      invoiceNumber,
      issuedOn: issueDate,
      currency: project.currency,
      periodLabel: includeAll ? "Unbilled time" : month,
      profile: billing,
      project,
      hours,
      amount,
    });
    const invoice: WorkInvoice = {
      id: uid(),
      projectId: project.id,
      invoiceNumber,
      amount,
      currency: project.currency,
      issueDate,
      dueDate,
      status: "issued",
      document,
      periodStart: includeAll ? undefined : start,
      periodEnd: includeAll ? undefined : end,
      createdAt: nowIso(),
    };
    await upsert("workInvoices", invoice);
    await upsert(
      "timeEntries",
      rows.map((entry) => ({ ...entry, invoiceId: invoice.id })),
    );
    await updateSettings({ billing: { ...billing, nextInvoiceNumber: nextNumber + 1 } });
    router.push(`/finance/${invoice.id}`);
  }

  async function saveBilling(form: FormData) {
    const next: BillingProfile = {
      legalName: String(form.get("legalName") || "").trim(),
      taxId: String(form.get("taxId") || "").trim(),
      addressLine: String(form.get("addressLine") || "").trim(),
      cityCountry: String(form.get("cityCountry") || "").trim(),
      email: String(form.get("email") || "").trim(),
      paymentHeading: String(form.get("paymentHeading") || "").trim() || "Wise Account:",
      accountHolder: String(form.get("accountHolder") || "").trim(),
      bic: String(form.get("bic") || "").trim(),
      iban: String(form.get("iban") || "").trim(),
      bankAddress: String(form.get("bankAddress") || "").trim(),
      nextInvoiceNumber: Number(form.get("nextInvoiceNumber") || 1) || 1,
    };
    await updateSettings({ billing: next });
    toast("Invoice details saved");
  }

  const projectInvoices = db.workInvoices
    .filter((invoice) => !projectId || invoice.projectId === projectId)
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Money"
        title="Finance"
        subtitle="Log time per project, apply the rate, see earnings, and generate a monthly invoice."
      />

      <Card>
        <div className="grid gap-3 sm:grid-cols-2">
          <Label text="Project">
            <Select
              value={projectId}
              onChange={(event) => setProjectId(event.target.value)}
              options={[
                { value: "", label: "All projects" },
                ...projects.map((item) => ({ value: item.id, label: `${item.name} · ${item.clientName}` })),
              ]}
            />
          </Label>
          <Label text="Month">
            <Input type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
          </Label>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card><Stat label="Hours this month" value={hoursLabel(periodHours)} /></Card>
        <Card><Stat label="Earnings this month" value={formatMoneyMark(currency, periodAmount)} /></Card>
        <Card><Stat label="Unbilled" value={formatMoneyMark(currency, unbilledAmount)} /></Card>
        <Card><Stat label="Paid" value={formatMoneyMark(currency, paid)} sub={`Invoiced ${formatMoneyMark(currency, invoiced)}`} /></Card>
      </div>

      {!projectId && (
        <Card title="Earnings by project" padded={false}>
          {earnings.length === 0 ? (
            <div className="p-5"><Empty>Add a project to start logging time.</Empty></div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="px-5 py-3 font-medium">Project</th>
                  <th className="px-5 py-3 font-medium">Hours</th>
                  <th className="px-5 py-3 font-medium">Earnings</th>
                  <th className="px-5 py-3 font-medium">Unbilled</th>
                </tr>
              </thead>
              <tbody>
                {earnings.map((row) => (
                  <tr key={row.project.id} className="border-t border-line">
                    <td className="px-5 py-3">
                      <button className="font-medium text-accent" onClick={() => setProjectId(row.project.id)}>
                        {row.project.name}
                      </button>
                    </td>
                    <td className="px-5 py-3 text-ink-2">{hoursLabel(row.hours)}</td>
                    <td className="px-5 py-3 text-ink-2">{formatMoneyMark(row.project.currency, row.amount)}</td>
                    <td className="px-5 py-3 text-ink-2">{formatMoneyMark(row.project.currency, row.unbilled)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      <Card title="Add a project">
        <form
          className="grid gap-3 sm:grid-cols-4"
          onSubmit={(event) => {
            event.preventDefault();
            void addProject(new FormData(event.currentTarget));
            event.currentTarget.reset();
          }}
        >
          <Label text="Project"><Input name="name" placeholder="Composity" required /></Label>
          <Label text="Client"><Input name="clientName" placeholder="Composity EOOD" required /></Label>
          <Label text="Currency">
            <Select name="currency" defaultValue="EUR" options={CURRENCIES.map((item) => ({ value: item, label: item }))} />
          </Label>
          <div className="flex items-end"><Button type="submit" variant="primary">Add project</Button></div>
        </form>
      </Card>

      {project && (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            <Card title={`Rate for ${project.name}`}>
              <form
                key={`rate-${project.id}`}
                className="grid gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  const rate = Number(form.get("hourlyRate"));
                  if (!(rate >= 0)) return toast("Enter a valid rate");
                  void saveProject({
                    hourlyRate: rate,
                    serviceTitle: String(form.get("serviceTitle") || "").trim() || "QA & Product management Services",
                    currency: String(form.get("currency") || project.currency),
                  });
                }}
              >
                <Label text={`Hourly rate (${project.currency})`}>
                  <Input name="hourlyRate" type="number" min="0" step="0.01" defaultValue={project.hourlyRate || ""} required />
                </Label>
                <Label text="Invoice description">
                  <Input name="serviceTitle" defaultValue={project.serviceTitle} />
                </Label>
                <Label text="Currency">
                  <Select name="currency" defaultValue={project.currency} options={CURRENCIES.map((item) => ({ value: item, label: item }))} />
                </Label>
                <Button type="submit">Save rate</Button>
              </form>
            </Card>

            <Card title="Log time">
              <p className="mb-3 text-sm text-muted">Date, hours, and what you worked on. The running total updates below.</p>
              <form
                key={`day-${project.id}`}
                className="grid gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = event.currentTarget;
                  void logTime(new FormData(form), "day").then(() => form.reset());
                }}
              >
                <div className="grid grid-cols-2 gap-3">
                  <Label text="Date"><Input name="workedOn" type="date" defaultValue={todayStr()} required /></Label>
                  <Label text="Hours"><Input name="hours" type="number" min="0.25" step="0.25" placeholder="6" required /></Label>
                </div>
                <Label text="Work"><Input name="description" placeholder="bgmovers + campaign" /></Label>
                <Button type="submit" variant="primary">Add day</Button>
              </form>
            </Card>
          </div>

          <Card title="Add a previous total">
            <p className="mb-3 text-sm text-muted">Use this when you already counted hours elsewhere. New days continue from that total.</p>
            <form
              key={`total-${project.id}-${month}`}
              className="grid gap-3 sm:grid-cols-4"
              onSubmit={(event) => {
                event.preventDefault();
                const form = event.currentTarget;
                void logTime(new FormData(form), "total").then(() => form.reset());
              }}
            >
              <Label text="As of"><Input name="workedOn" type="date" defaultValue={end} required /></Label>
              <Label text="Hours"><Input name="hours" type="number" min="0.25" step="0.25" required /></Label>
              <Label text="Label"><Input name="description" placeholder="Nov 6 – Dec 7 total" /></Label>
              <div className="flex items-end"><Button type="submit">Add total</Button></div>
            </form>
          </Card>

          <Card
            title="Time log"
            action={
              <span className="text-xs text-muted">
                Running total {hoursLabel(running.at(-1)?.hours || 0)}h · {formatMoneyMark(project.currency, running.at(-1)?.amount || 0)}
              </span>
            }
            padded={false}
          >
            {running.length === 0 ? (
              <div className="p-5"><Empty>No time logged for this month yet.</Empty></div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-muted">
                  <tr>
                    <th className="px-5 py-3 font-medium">Date</th>
                    <th className="px-5 py-3 font-medium">Work</th>
                    <th className="px-5 py-3 font-medium">Hours</th>
                    <th className="px-5 py-3 font-medium">Amount</th>
                    <th className="px-5 py-3 font-medium">Running</th>
                    <th className="px-5 py-3 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {running.map(({ entry, hours, amount }) => (
                    <tr key={entry.id} className="border-t border-line">
                      <td className="px-5 py-3">{entry.workedOn}</td>
                      <td className="px-5 py-3 text-ink-2">
                        {entry.kind === "total" ? "Total · " : ""}
                        {entry.description || "—"}
                        {entry.invoiceId ? " · invoiced" : ""}
                      </td>
                      <td className="px-5 py-3 text-ink-2">{hoursLabel(entry.hours)}</td>
                      <td className="px-5 py-3 text-ink-2">{formatMoneyMark(project.currency, entry.amount)}</td>
                      <td className="px-5 py-3 font-medium">{hoursLabel(hours)}h · {formatMoneyMark(project.currency, amount)}</td>
                      <td className="px-5 py-3">
                        {!entry.invoiceId && (
                          <Button size="sm" variant="ghost" onClick={() => void remove("timeEntries", entry.id)}>Remove</Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>

          <Card title="Generate monthly invoice">
            <p className="mb-3 text-sm text-muted">
              Bills unbilled time for {project.name} in {month}: {hoursLabel(unbilledHours)}h · {formatMoneyMark(project.currency, unbilledAmount)}.
            </p>
            <form
              key={`invoice-${project.id}-${month}`}
              className="grid gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                void generateInvoice(new FormData(event.currentTarget));
              }}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <Label text="Issue date"><Input name="issueDate" type="date" defaultValue={todayStr()} required /></Label>
                <Label text="Due date"><Input name="dueDate" type="date" defaultValue={addDays(todayStr(), 14)} required /></Label>
              </div>
              <label className="flex items-center gap-2 text-sm text-ink-2">
                <input type="checkbox" name="includeAll" value="1" />
                Include all unbilled time, not only this month
              </label>
              <Button type="submit" variant="primary" disabled={projectUnbilled.length === 0}>Generate invoice</Button>
            </form>
          </Card>

          <Card title={`Bill to · ${project.clientName}`}>
            <form
              key={`bill-${project.id}`}
              className="grid gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                void saveProject({
                  legalName: String(form.get("legalName") || "").trim() || undefined,
                  companyId: String(form.get("companyId") || "").trim() || undefined,
                  vatId: String(form.get("vatId") || "").trim() || undefined,
                  billingAddress: String(form.get("billingAddress") || "").trim() || undefined,
                });
              }}
            >
              <Label text="Legal name"><Input name="legalName" defaultValue={project.legalName || project.clientName} /></Label>
              <Label text="Company ID"><Input name="companyId" defaultValue={project.companyId || ""} /></Label>
              <Label text="VAT ID"><Input name="vatId" defaultValue={project.vatId || ""} /></Label>
              <Label text="Address"><Textarea name="billingAddress" defaultValue={project.billingAddress || ""} placeholder={"Street\nCity, Country"} /></Label>
              <Button type="submit">Save client billing</Button>
            </form>
          </Card>
        </>
      )}

      <Card title="Invoices">
        {projectInvoices.length === 0 ? (
          <Empty>No invoices yet.</Empty>
        ) : (
          <div className="divide-y divide-line">
            {projectInvoices.map((invoice) => {
              const owner = projects.find((item) => item.id === invoice.projectId);
              return (
                <div key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <Link href={`/finance/${invoice.id}`} className="font-medium text-accent">{invoice.invoiceNumber}</Link>
                    <div className="text-xs text-muted">{owner?.name || "Project"} · {invoice.issueDate} · {invoice.status}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{formatMoneyMark(invoice.currency, invoice.amount)}</span>
                    {invoice.status === "issued" && (
                      <Button size="sm" onClick={() => void upsert("workInvoices", { ...invoice, status: "paid" })}>Mark paid</Button>
                    )}
                    {invoice.status !== "void" && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          void upsert("workInvoices", { ...invoice, status: "void" });
                          const linked = db.timeEntries.filter((entry) => entry.invoiceId === invoice.id);
                          if (linked.length) void upsert("timeEntries", linked.map((entry) => ({ ...entry, invoiceId: undefined })));
                        }}
                      >
                        Void
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card title="Your invoice details">
        <p className="mb-3 text-sm text-muted">Printed in From and Payment Information. Stored in Onward, not in the code.</p>
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            void saveBilling(new FormData(event.currentTarget));
          }}
        >
          <Label text="Name"><Input name="legalName" defaultValue={billing.legalName} /></Label>
          <Label text="PIN / tax ID"><Input name="taxId" defaultValue={billing.taxId} /></Label>
          <Label text="Address"><Input name="addressLine" defaultValue={billing.addressLine} /></Label>
          <Label text="City, country"><Input name="cityCountry" defaultValue={billing.cityCountry} /></Label>
          <Label text="Email"><Input name="email" type="email" defaultValue={billing.email} /></Label>
          <Label text="Payment heading"><Input name="paymentHeading" defaultValue={billing.paymentHeading} /></Label>
          <Label text="Account holder"><Input name="accountHolder" defaultValue={billing.accountHolder} /></Label>
          <Label text="BIC"><Input name="bic" defaultValue={billing.bic} /></Label>
          <Label text="IBAN"><Input name="iban" defaultValue={billing.iban} /></Label>
          <Label text="Next invoice number"><Input name="nextInvoiceNumber" type="number" min="1" step="1" defaultValue={billing.nextInvoiceNumber} /></Label>
          <div className="sm:col-span-2">
            <Label text="Bank address"><Textarea name="bankAddress" defaultValue={billing.bankAddress} /></Label>
          </div>
          <Button type="submit">Save invoice details</Button>
        </form>
      </Card>
    </div>
  );
}
