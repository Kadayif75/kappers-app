// Veilige in-memory store voor e-mail verificatiecodes (OTP)
// In productie met meerdere instances kan dit eventueel gekoppeld worden aan Redis of een DB tabel.

interface OtpEntry {
  code: string
  expiresAt: number
}

const globalForOtp = global as unknown as { otpStore?: Map<string, OtpEntry> }
const otpMap = globalForOtp.otpStore || new Map<string, OtpEntry>()
if (process.env.NODE_ENV !== 'production') globalForOtp.otpStore = otpMap

export const otpStore = {
  set(email: string, code: string, ttlSeconds = 600) {
    const key = email.trim().toLowerCase()
    otpMap.set(key, {
      code,
      expiresAt: Date.now() + ttlSeconds * 1000
    })
  },

  verify(email: string, code: string): { valid: boolean; reason?: string } {
    const key = email.trim().toLowerCase()
    const entry = otpMap.get(key)

    if (!entry) {
      return { valid: false, reason: 'Er is geen actieve verificatiecode voor dit e-mailadres. Vraag een nieuwe code aan.' }
    }

    if (Date.now() > entry.expiresAt) {
      otpMap.delete(key)
      return { valid: false, reason: 'De verificatiecode is verlopen. Vraag een nieuwe code aan.' }
    }

    if (entry.code !== code.trim()) {
      return { valid: false, reason: 'De ingevulde verificatiecode is onjuist.' }
    }

    // Code is geldig, verwijder direct om hergebruik te voorkomen
    otpMap.delete(key)
    return { valid: true }
  }
}
