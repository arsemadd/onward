import type { BillingProfile, InvoiceDocument, TimeEntry, WorkProject } from "./types";

export const emptyBilling = (): BillingProfile => ({
  legalName: "",
  taxId: "",
  addressLine: "",
  cityCountry: "",
  email: "",
  paymentHeading: "Wise Account:",
  accountHolder: "",
  bic: "",
  iban: "",
  bankAddress: "",
  nextInvoiceNumber: 1,
});

export const roundMoney = (value: number) => Math.round(value * 100) / 100;

export const entryAmount = (hours: number, rate: number) => roundMoney(hours * rate);

export const currencyMark = (currency: string) => {
  if (currency === "EUR") return "€";
  if (currency === "USD") return "$";
  if (currency === "GBP") return "£";
  return `${currency} `;
};

export const formatMoneyMark = (currency: string, value: number) =>
  `${currencyMark(currency)}${value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const monthBounds = (month: string) => {
  const [year, mon] = month.split("-").map(Number);
  const start = `${month}-01`;
  const endDate = new Date(Date.UTC(year, mon, 0));
  const end = endDate.toISOString().slice(0, 10);
  return { start, end };
};

export const currentMonth = () => new Date().toISOString().slice(0, 7);

export const formatIssued = (iso: string) => {
  const date = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

export const hoursLabel = (hours: number) =>
  Number.isInteger(hours) ? String(hours) : hours.toFixed(2).replace(/0$/, "");

const splitLines = (value: string | null | undefined) =>
  (value || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

export const sortEntries = (entries: TimeEntry[]) =>
  entries
    .slice()
    .sort((a, b) => a.workedOn.localeCompare(b.workedOn) || a.createdAt.localeCompare(b.createdAt));

export const buildInvoiceDocument = (input: {
  invoiceNumber: string;
  issuedOn: string;
  currency: string;
  periodLabel: string;
  profile: BillingProfile | null;
  project: WorkProject;
  hours: number;
  amount: number;
}): InvoiceDocument => {
  const profile = input.profile;
  const fromLines = [
    profile?.legalName,
    profile?.taxId ? `PIN:${profile.taxId}` : null,
    profile?.addressLine,
    profile?.cityCountry,
    profile?.email,
  ].filter((line): line is string => Boolean(line && line.trim()));

  const billLines = [
    input.project.legalName || input.project.clientName || input.project.name,
    input.project.companyId ? `ID:${input.project.companyId}` : null,
    input.project.vatId ? `VAT ID: ${input.project.vatId}` : null,
    ...splitLines(input.project.billingAddress).map((line, index) =>
      index === 0 && !line.toLowerCase().startsWith("address") ? `Address:${line}` : line,
    ),
  ].filter((line): line is string => Boolean(line && line.trim()));

  const paymentLines = [
    profile?.accountHolder ? `Account holder: ${profile.accountHolder}` : null,
    profile?.bic ? `BIC: ${profile.bic}` : null,
    profile?.iban ? `IBAN: ${profile.iban}` : null,
    ...splitLines(profile?.bankAddress).map((line, index) =>
      index === 0 ? `Wise's address: ${line}` : line,
    ),
  ].filter((line): line is string => Boolean(line && line.trim()));

  return {
    invoiceNumber: input.invoiceNumber,
    issuedOn: input.issuedOn,
    from: { name: "From:", lines: fromLines },
    billTo: { name: "Bill to:", lines: billLines },
    lines: [
      {
        no: 1,
        description: input.project.serviceTitle || "QA & Product management Services",
        hours: input.hours,
        amount: input.amount,
      },
    ],
    currency: input.currency,
    total: input.amount,
    paymentHeading: profile?.paymentHeading || "Wise Account:",
    paymentLines,
    periodLabel: input.periodLabel,
  };
};
