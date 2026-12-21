import DashboardPage from "@/app/(dashboard)/dashboard/page"
import { modulesVisibleToFunction } from "@/lib/functionRegistry"
import { loadSettingsServer } from "@/lib/settingsServer"
import { normalizeFinanceSlaDays } from "@/modules/finance/financeSla"

export const dynamic = "force-dynamic"

export default function FinanceDepartmentPage() {
  const settings = loadSettingsServer()
  return (
    <DashboardPage
      moduleScope={modulesVisibleToFunction("finance")}
      title="Finance Team - Dashboard"
      detailBasePath="/departments/finance/requests"
      financeSlaTargets={{
        reimbursement: normalizeFinanceSlaDays(settings.financeSlaWorkingDays),
        invoice: normalizeFinanceSlaDays(settings.prePaidInvoiceSlaWorkingDays),
      }}
      moduleLinks={{
        finance_reimbursement: "/departments/finance/reimbursement",
        finance_travel_reimbursement: "/departments/finance/travel-reimbursement",
        finance_invoice_payment: "/departments/finance/invoices",
      }}
    />
  )
}
