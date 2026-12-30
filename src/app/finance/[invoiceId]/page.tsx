"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { InvoiceDocumentView } from "@/components/invoice-document";
import { useDB } from "@/components/StoreProvider";
import { Button, Empty } from "@/components/ui";

export default function InvoicePage() {
  const params = useParams<{ invoiceId: string }>();
  const { db } = useDB();
  const invoice = db.workInvoices.find((item) => item.id === params.invoiceId);

  if (!invoice) {
    return (
      <div className="space-y-4">
        <Link href="/finance" className="text-sm text-accent">Back to finance</Link>
        <Empty>Invoice not found.</Empty>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/finance" className="text-sm text-accent">Back to finance</Link>
        <Button variant="primary" onClick={() => window.print()}>Print / save PDF</Button>
      </div>
      <div className="overflow-hidden rounded-3xl border border-line bg-white print:rounded-none print:border-0">
        <InvoiceDocumentView doc={invoice.document} />
      </div>
    </div>
  );
}
