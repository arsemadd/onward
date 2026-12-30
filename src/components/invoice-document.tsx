"use client";

import { Courier_Prime, Montserrat } from "next/font/google";
import { formatIssued, formatMoneyMark, hoursLabel } from "@/lib/billing";
import type { InvoiceDocument } from "@/lib/types";

const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

const courier = Courier_Prime({
  subsets: ["latin"],
  weight: ["400", "700"],
});

export function InvoiceDocumentView({ doc }: { doc: InvoiceDocument }) {
  const line = doc.lines[0];

  return (
    <article className={`${montserrat.className} mx-auto w-full max-w-[760px] bg-white px-10 py-10 text-[#222] print:max-w-none print:px-8 print:py-6`}>
      <div className="flex items-start justify-between gap-8">
        <h1 className="text-[22px] font-bold tracking-[0.08em]">INVOICE</h1>
        <div className="min-w-[240px] pt-6 text-right">
          <p className="text-[12px] text-[#666]">
            Invoice No:{" "}
            <span className={`${courier.className} text-[16px] text-[#222]`}>{doc.invoiceNumber}</span>
          </p>
          <div className="mt-2 border-t border-[#d9d4cc]" />
        </div>
      </div>

      <div className="mt-8 grid gap-8 sm:grid-cols-2">
        <div>
          <p className="text-[15px] font-bold">From:</p>
          <div className={`${courier.className} mt-1 text-[14px] leading-6`}>
            {doc.from.lines.map((item) => (
              <p key={item}>{item}</p>
            ))}
          </div>
          <p className="mt-8 text-[15px] font-bold">Date Issued:</p>
          <p className={`${courier.className} mt-1 text-[16px]`}>{formatIssued(doc.issuedOn)}</p>
        </div>
        <div>
          <p className="text-[15px] font-bold">Bill to:</p>
          <div className={`${courier.className} mt-1 text-[14px] leading-6`}>
            {doc.billTo.lines.map((item) => (
              <p key={item}>{item}</p>
            ))}
          </div>
        </div>
      </div>

      <table className="mt-10 w-full border-collapse text-left">
        <thead>
          <tr className="bg-[#e7ddd4] text-[12px] tracking-[0.04em]">
            <th className="w-16 border border-[#d9cfc6] px-4 py-4 text-center font-medium">NO</th>
            <th className="border border-[#d9cfc6] px-4 py-4 font-medium">DESCRIPTION</th>
            <th className="w-28 border border-[#d9cfc6] px-3 py-4 text-center font-medium leading-4">
              Logged
              <br />
              time
            </th>
            <th className="w-32 border border-[#d9cfc6] px-4 py-4 text-right font-medium">SUBTOTAL</th>
          </tr>
        </thead>
        <tbody>
          <tr className="align-top">
            <td className={`${courier.className} border-x border-[#efeae4] px-4 py-5 text-center text-[16px]`}>{line?.no || 1}</td>
            <td className={`${courier.className} border-x border-[#efeae4] px-4 py-5 text-[15px] leading-6 whitespace-pre-line`}>{line?.description}</td>
            <td className={`${courier.className} border-x border-[#efeae4] px-3 py-5 text-center text-[14px]`}>{line ? hoursLabel(line.hours) : "—"}</td>
            <td className={`${courier.className} border-x border-[#efeae4] px-4 py-5 text-right text-[14px]`}>
              {line ? formatMoneyMark(doc.currency, line.amount) : "—"}
            </td>
          </tr>
          <tr>
            <td className="h-48 border-x border-[#efeae4]" />
            <td className="border-x border-[#efeae4]" />
            <td className="border-x border-[#efeae4]" />
            <td className="border-x border-[#efeae4]" />
          </tr>
        </tbody>
        <tfoot>
          <tr className="bg-[#b7b1aa] text-white">
            <td colSpan={2} className="border border-[#b7b1aa]" />
            <td className="border border-[#b7b1aa] px-3 py-4 text-right text-[12px] font-medium tracking-[0.06em]">GRAND TOTAL</td>
            <td className={`${courier.className} border border-[#b7b1aa] px-4 py-4 text-right text-[14px] text-[#222]`}>
              {formatMoneyMark(doc.currency, doc.total)}
            </td>
          </tr>
        </tfoot>
      </table>

      <div className="mt-10">
        <p className="text-[14px]">Payment Information</p>
        <p className={`${courier.className} mt-2 text-[16px]`}>{doc.paymentHeading}</p>
        <div className={`${courier.className} text-[13.5px] leading-6`}>
          {doc.paymentLines.map((item) => (
            <p key={item}>{item}</p>
          ))}
        </div>
      </div>
    </article>
  );
}
