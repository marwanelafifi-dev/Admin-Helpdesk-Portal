export const renewalTestRecipient = "marwan.elafifi@si-ware.com"

export function canReceiveRenewalTest(email?: string | null) {
  return email?.trim().toLowerCase() === renewalTestRecipient
}
