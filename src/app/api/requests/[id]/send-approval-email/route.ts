import { NextResponse } from "next/server"
import { canAccessRequest } from "@/lib/requestAccess"
import { auth } from "@/auth"
import { requestStore } from "@/lib/requestStore"
import { signApprovalToken } from "@/lib/approvalToken"
import { sendPurchaseApprovalEmail, sendShippingApprovalEmail, sendTravelApprovalEmail, sendReimbursementApprovalEmail, sendTravelReimbursementApprovalEmail, sendInvoicePaymentApprovalEmail } from "@/lib/emailService"
import { requiresManagerApproval } from "@/lib/functionRegistry"
import { managerApprovalDate } from "@/lib/approvalRules"
import { resolveRequestManagerEmail, resolveRequestManagerName } from "@/lib/requestManager"
import { requestEmailRecipients } from "@/lib/requestEmailRecipients"

export const runtime = "nodejs"

/**
 * POST /api/requests/:id/send-approval-email
 *
 * Sends the Approval email to the request's Direct Manager with signed
 * Approve/Reject buttons when an eligible request is awaiting approval.
 *
 * Server-side so we can:
 *   - resolve the manager's email via the shared company-data.json
 *   - sign the one-shot HMAC tokens using AUTH_SECRET (never exposed
 *     to the browser)
 *   - send the email via the pooled SMTP transporter
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { id } = await params
  const request = requestStore.get(id)
  if (!request) {
    return NextResponse.json({ error: "Request not found" }, { status: 404 })
  }
  if (!canAccessRequest(session.user, id)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  if (!requiresManagerApproval(request)) {
    return NextResponse.json({ error: "This request does not require approval." }, { status: 400 })
  }
  if (request.status !== "awaiting_approval" || managerApprovalDate(request)) {
    return NextResponse.json({ error: "This request is not awaiting an approval decision." }, { status: 409 })
  }

  const payload = (request.payload ?? {}) as Record<string, any>
  const managerName = resolveRequestManagerName(request)

  // Resolve manager email from the shared company-data.json. Accepts
  // both legacy string entries and the newer { name, email } shape.
  const managerEmail = resolveRequestManagerEmail(request) ?? ""

  if (!managerEmail) {
    return NextResponse.json(
      { error: managerName ? `No email on file for "${managerName}". Check the approver in Company Data.` : "Select an approver with an email address." },
      { status: 400 }
    )
  }

  const { to, cc } = requestEmailRecipients(request, "approval", managerEmail)
  if (!to.length) return NextResponse.json({ error: "Select an individual manager email." }, { status: 400 })

  const baseUrl = (
    process.env.NEXTAUTH_URL ??
    process.env.AUTH_URL ??
    new URL(req.url).origin
  ).replace(/\/$/, "")
  // Bind the tokens to the manager's email so only the intended recipient
  // can use them. The verify route compares this against the request's
  // current Direct Manager before applying the decision.
  const approveToken = signApprovalToken(id, "approve", managerEmail)
  const rejectToken = signApprovalToken(id, "reject", managerEmail)
  const approveUrl = `${baseUrl}/api/requests/${encodeURIComponent(id)}/approve?token=${approveToken}`
  const rejectUrl  = `${baseUrl}/api/requests/${encodeURIComponent(id)}/reject?token=${rejectToken}`

  try {
    if (request.module.startsWith("finance_")) {
      const common = {
        to: to[0], cc, managerName, requestId: id, requestTitle: request.title,
        requesterName: request.requesterName, requesterEmail: request.requesterEmail,
        amount: payload.amount, currency: payload.currency, approveUrl, rejectUrl,
      }
      if (request.module === "finance_invoice_payment") {
        await sendInvoicePaymentApprovalEmail({
          ...common, supplier: payload.supplier, poNumbers: payload.poNumbers,
          invoiceRows: payload.invoiceRows, paymentMethod: payload.paymentMethod,
          totalsByCurrency: payload.totalsByCurrency,
        })
      } else {
        const send = request.module === "finance_reimbursement" ? sendReimbursementApprovalEmail : sendTravelReimbursementApprovalEmail
        await send({
          ...common, costCenter: payload.costCenter, expenseRows: payload.expenseRows,
          totalsByCurrency: payload.refundTotalsByCurrency ?? payload.totalsByCurrency,
        })
      }
    } else if (request.module === "purchase") {
      await sendPurchaseApprovalEmail({
        to: to[0],
        cc,
        managerName,
        requestId: request.id,
        requestTitle: request.title,
        itemTitle: payload.itemTitle,
        description: payload.description,
        category: payload.category,
        platform: payload.platform,
        supplier: payload.supplier,
        productUrl: payload.productUrl,
        quantity: typeof payload.quantity === "number" ? payload.quantity : undefined,
        estimatedPrice: typeof payload.estimatedPrice === "number" ? payload.estimatedPrice : undefined,
        costCenter: payload.costCenter,
        businessJustification: payload.businessJustification,
        notes: payload.notes,
        requesterName: request.requesterName,
        requesterEmail: request.requesterEmail,
        approveUrl,
        rejectUrl,
      })
    } else if (request.module === "shipping") {
      await sendShippingApprovalEmail({
        to: to[0],
        cc,
        managerName,
        requestId: request.id,
        requestTitle: request.title,
        direction: payload.direction,
        carrier: payload.carrier || payload.carrierName,
        trackingNumber: payload.trackingNumber,
        poNumber: payload.poNumber,
        costCenter: payload.costCenter,
        expectedDeliveryDate: payload.expectedDeliveryDate,
        description: payload.description,
        notes: payload.notes,
        requesterName: request.requesterName,
        requesterEmail: request.requesterEmail,
        approveUrl,
        rejectUrl,
      })
    } else if (request.module === "travel") {
      await sendTravelApprovalEmail({
        to: to[0],
        cc,
        managerName,
        requestId: request.id,
        requestTitle: request.title,
        travelType: payload.travelType,
        authorizedManager: payload.authorizedManager,
        costCenter: payload.costCenter,
        division: payload.division,
        destination: payload.destination,
        dateFrom: payload.dateFrom,
        dateTo: payload.dateTo,
        purposeOfTrip: payload.purposeOfTrip,
        tripServices: payload.tripServices,
        hotelNameOrLink: payload.hotelNameOrLink,
        flightNameOrLink: payload.flightNameOrLink,
        tripAllowance: payload.tripAllowance,
        airTicket: payload.airTicket,
        hotel: payload.hotel,
        transportationCarRental: payload.transportationCarRental,
        others: payload.others,
        othersAmount: payload.othersAmount,
        currency: payload.currency,
        estimatedTotalCosts: payload.estimatedTotalCosts,
        paymentMethod: payload.paymentMethod,
        paymentAmount: payload.paymentAmount,
        cashAmount: payload.cashAmount,
        creditCardAmount: payload.creditCardAmount,
        paymentCurrency: payload.paymentCurrency,
        notes: payload.notes,
        requesterName: request.requesterName,
        requesterEmail: request.requesterEmail,
        approveUrl,
        rejectUrl,
      })
    }
    return NextResponse.json({ ok: true, to: to[0], cc })
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    console.error("[approval-email] Failed to send", { id, error: msg })
    return NextResponse.json({ error: `Failed to send approval email: ${msg}` }, { status: 500 })
  }
}
