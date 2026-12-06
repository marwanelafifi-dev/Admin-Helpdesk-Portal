import { markOverdueContractRenewals, refreshRenewalCycles, runContractRenewalNotifications, syncContractRenewalEmployees } from "./contractRenewalService"

let started = false
let lastRunDate = ""
function cairoClock(now = new Date()) { const values = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(now); const get = (type: Intl.DateTimeFormatPartTypes) => values.find((value) => value.type === type)?.value ?? ""; return { date: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")) } }
export async function runContractRenewalJob() { await syncContractRenewalEmployees(); refreshRenewalCycles(); const notices = await runContractRenewalNotifications(); const overdue = markOverdueContractRenewals(); return { notices, overdue } }
export function startContractRenewalScheduler() { if (started) return; started = true; const tick = async () => { const clock = cairoClock(); if (clock.hour !== 9 || clock.date === lastRunDate) return; lastRunDate = clock.date; try { const summary = await runContractRenewalJob(); console.log(`[contract-renewals] completed: ${summary.notices} notices, ${summary.overdue} overdue`) } catch (error) { console.error("[contract-renewals] job failed:", error) } }; setTimeout(tick, 20_000); setInterval(tick, 5 * 60 * 1000) }
