'use client'
import { useState, useRef, useEffect } from 'react'

export interface Country {
  code: string
  name: string
  dialCode: string
  minDigits: number
  maxDigits: number
  example: string
}

// Volledige lijst van alle landen ter wereld
export const ALL_COUNTRIES: Country[] = [
  { code: 'NL', name: 'Nederland', dialCode: '+31', minDigits: 9, maxDigits: 9, example: '6 12345678' },
  { code: 'BE', name: 'België', dialCode: '+32', minDigits: 8, maxDigits: 9, example: '471 234567' },
  { code: 'DE', name: 'Duitsland', dialCode: '+49', minDigits: 10, maxDigits: 11, example: '151 23456789' },
  { code: 'FR', name: 'Frankrijk', dialCode: '+33', minDigits: 9, maxDigits: 9, example: '6 12 34 56 78' },
  { code: 'ES', name: 'Spanje', dialCode: '+34', minDigits: 9, maxDigits: 9, example: '612 345 678' },
  { code: 'GB', name: 'Verenigd Koninkrijk', dialCode: '+44', minDigits: 10, maxDigits: 10, example: '7123 456789' },
  { code: 'US', name: 'Verenigde Staten / Canada', dialCode: '+1', minDigits: 10, maxDigits: 10, example: '202 555 0123' },
  { code: 'TR', name: 'Turkije', dialCode: '+90', minDigits: 10, maxDigits: 10, example: '512 345 6789' },
  { code: 'MA', name: 'Marokko', dialCode: '+212', minDigits: 9, maxDigits: 9, example: '612 345678' },
  { code: 'SR', name: 'Suriname', dialCode: '+597', minDigits: 7, maxDigits: 7, example: '8123456' },
  { code: 'CO', name: 'Colombia', dialCode: '+57', minDigits: 10, maxDigits: 10, example: '300 123 4567' },
  { code: 'AF', name: 'Afghanistan', dialCode: '+93', minDigits: 9, maxDigits: 9, example: '70 123 4567' },
  { code: 'AL', name: 'Albanië', dialCode: '+355', minDigits: 8, maxDigits: 9, example: '68 123 4567' },
  { code: 'DZ', name: 'Algerije', dialCode: '+213', minDigits: 9, maxDigits: 9, example: '551 23 45 67' },
  { code: 'AD', name: 'Andorra', dialCode: '+376', minDigits: 6, maxDigits: 6, example: '312 345' },
  { code: 'AO', name: 'Angola', dialCode: '+244', minDigits: 9, maxDigits: 9, example: '912 345 678' },
  { code: 'AR', name: 'Argentinië', dialCode: '+54', minDigits: 10, maxDigits: 10, example: '11 1234 5678' },
  { code: 'AM', name: 'Armenië', dialCode: '+374', minDigits: 8, maxDigits: 8, example: '10 123 456' },
  { code: 'AU', name: 'Australië', dialCode: '+61', minDigits: 9, maxDigits: 9, example: '412 345 678' },
  { code: 'AT', name: 'Oostenrijk', dialCode: '+43', minDigits: 10, maxDigits: 11, example: '664 1234567' },
  { code: 'AZ', name: 'Azerbeidjan', dialCode: '+994', minDigits: 9, maxDigits: 9, example: '50 123 45 67' },
  { code: 'BS', name: 'Bahama\'s', dialCode: '+1242', minDigits: 7, maxDigits: 7, example: '321 4567' },
  { code: 'BH', name: 'Bahrein', dialCode: '+973', minDigits: 8, maxDigits: 8, example: '3912 3456' },
  { code: 'BD', name: 'Bangladesh', dialCode: '+880', minDigits: 10, maxDigits: 10, example: '1712 345678' },
  { code: 'BB', name: 'Barbados', dialCode: '+1246', minDigits: 7, maxDigits: 7, example: '230 1234' },
  { code: 'BY', name: 'Wit-Rusland', dialCode: '+375', minDigits: 9, maxDigits: 9, example: '29 123 45 67' },
  { code: 'BZ', name: 'Belize', dialCode: '+501', minDigits: 7, maxDigits: 7, example: '610 1234' },
  { code: 'BJ', name: 'Benin', dialCode: '+229', minDigits: 8, maxDigits: 8, example: '97 12 34 56' },
  { code: 'BT', name: 'Bhutan', dialCode: '+975', minDigits: 8, maxDigits: 8, example: '17 12 34 56' },
  { code: 'BO', name: 'Bolivia', dialCode: '+591', minDigits: 8, maxDigits: 8, example: '712 34567' },
  { code: 'BA', name: 'Bosnië en Herzegovina', dialCode: '+387', minDigits: 8, maxDigits: 8, example: '61 123 456' },
  { code: 'BW', name: 'Botswana', dialCode: '+267', minDigits: 8, maxDigits: 8, example: '71 234 567' },
  { code: 'BR', name: 'Brazilië', dialCode: '+55', minDigits: 10, maxDigits: 11, example: '11 91234 5678' },
  { code: 'BG', name: 'Bulgarije', dialCode: '+359', minDigits: 9, maxDigits: 9, example: '87 123 4567' },
  { code: 'BF', name: 'Burkina Faso', dialCode: '+226', minDigits: 8, maxDigits: 8, example: '70 12 34 56' },
  { code: 'BI', name: 'Burundi', dialCode: '+257', minDigits: 8, maxDigits: 8, example: '79 12 34 56' },
  { code: 'KH', name: 'Cambodja', dialCode: '+855', minDigits: 8, maxDigits: 9, example: '12 345 678' },
  { code: 'CM', name: 'Kameroen', dialCode: '+237', minDigits: 9, maxDigits: 9, example: '6 71 23 45 67' },
  { code: 'CA', name: 'Canada', dialCode: '+1', minDigits: 10, maxDigits: 10, example: '416 555 0123' },
  { code: 'CL', name: 'Chili', dialCode: '+56', minDigits: 9, maxDigits: 9, example: '9 1234 5678' },
  { code: 'CN', name: 'China', dialCode: '+86', minDigits: 11, maxDigits: 11, example: '139 1234 5678' },
  { code: 'CR', name: 'Costa Rica', dialCode: '+506', minDigits: 8, maxDigits: 8, example: '8123 4567' },
  { code: 'HR', name: 'Kroatië', dialCode: '+385', minDigits: 8, maxDigits: 9, example: '91 123 4567' },
  { code: 'CU', name: 'Cuba', dialCode: '+53', minDigits: 8, maxDigits: 8, example: '5 1234567' },
  { code: 'CY', name: 'Cyprus', dialCode: '+357', minDigits: 8, maxDigits: 8, example: '99 123456' },
  { code: 'CZ', name: 'Tsjechië', dialCode: '+420', minDigits: 9, maxDigits: 9, example: '601 123 456' },
  { code: 'DK', name: 'Denemarken', dialCode: '+45', minDigits: 8, maxDigits: 8, example: '20 12 34 56' },
  { code: 'DO', name: 'Dominicaanse Republiek', dialCode: '+1809', minDigits: 7, maxDigits: 7, example: '221 1234' },
  { code: 'EC', name: 'Ecuador', dialCode: '+593', minDigits: 9, maxDigits: 9, example: '99 123 4567' },
  { code: 'EG', name: 'Egypte', dialCode: '+20', minDigits: 10, maxDigits: 10, example: '100 123 4567' },
  { code: 'SV', name: 'El Salvador', dialCode: '+503', minDigits: 8, maxDigits: 8, example: '7012 3456' },
  { code: 'EE', name: 'Estland', dialCode: '+372', minDigits: 7, maxDigits: 8, example: '5123 4567' },
  { code: 'ET', name: 'Ethiopië', dialCode: '+251', minDigits: 9, maxDigits: 9, example: '91 123 4567' },
  { code: 'FI', name: 'Finland', dialCode: '+358', minDigits: 9, maxDigits: 10, example: '40 123 4567' },
  { code: 'GE', name: 'Georgië', dialCode: '+995', minDigits: 9, maxDigits: 9, example: '591 12 34 56' },
  { code: 'GH', name: 'Ghana', dialCode: '+233', minDigits: 9, maxDigits: 9, example: '24 123 4567' },
  { code: 'GR', name: 'Griekenland', dialCode: '+30', minDigits: 10, maxDigits: 10, example: '691 234 5678' },
  { code: 'GT', name: 'Guatemala', dialCode: '+502', minDigits: 8, maxDigits: 8, example: '5123 4567' },
  { code: 'HT', name: 'Haïti', dialCode: '+509', minDigits: 8, maxDigits: 8, example: '34 12 3456' },
  { code: 'HN', name: 'Honduras', dialCode: '+504', minDigits: 8, maxDigits: 8, example: '9123 4567' },
  { code: 'HK', name: 'Hongkong', dialCode: '+852', minDigits: 8, maxDigits: 8, example: '9123 4567' },
  { code: 'HU', name: 'Hongarije', dialCode: '+36', minDigits: 9, maxDigits: 9, example: '20 123 4567' },
  { code: 'IS', name: 'IJsland', dialCode: '+354', minDigits: 7, maxDigits: 7, example: '612 3456' },
  { code: 'IN', name: 'India', dialCode: '+91', minDigits: 10, maxDigits: 10, example: '91234 56789' },
  { code: 'ID', name: 'Indonesië', dialCode: '+62', minDigits: 10, maxDigits: 11, example: '812 3456 789' },
  { code: 'IR', name: 'Iran', dialCode: '+98', minDigits: 10, maxDigits: 10, example: '912 345 6789' },
  { code: 'IQ', name: 'Irak', dialCode: '+964', minDigits: 10, maxDigits: 10, example: '790 123 4567' },
  { code: 'IE', name: 'Ierland', dialCode: '+353', minDigits: 9, maxDigits: 9, example: '85 123 4567' },
  { code: 'IL', name: 'Israël', dialCode: '+972', minDigits: 9, maxDigits: 9, example: '50 123 4567' },
  { code: 'IT', name: 'Italië', dialCode: '+39', minDigits: 10, maxDigits: 10, example: '312 345 6789' },
  { code: 'JM', name: 'Jamaica', dialCode: '+1876', minDigits: 7, maxDigits: 7, example: '312 3456' },
  { code: 'JP', name: 'Japan', dialCode: '+81', minDigits: 10, maxDigits: 10, example: '90 1234 5678' },
  { code: 'JO', name: 'Jordanië', dialCode: '+962', minDigits: 9, maxDigits: 9, example: '7 9123 4567' },
  { code: 'KZ', name: 'Kazachstan', dialCode: '+7', minDigits: 10, maxDigits: 10, example: '701 123 4567' },
  { code: 'KE', name: 'Kenia', dialCode: '+254', minDigits: 9, maxDigits: 9, example: '712 345678' },
  { code: 'KW', name: 'Koeweit', dialCode: '+965', minDigits: 8, maxDigits: 8, example: '9123 4567' },
  { code: 'LV', name: 'Letland', dialCode: '+371', minDigits: 8, maxDigits: 8, example: '21 234 567' },
  { code: 'LB', name: 'Libanon', dialCode: '+961', minDigits: 7, maxDigits: 8, example: '71 123 456' },
  { code: 'LY', name: 'Libië', dialCode: '+218', minDigits: 9, maxDigits: 9, example: '91 123 4567' },
  { code: 'LT', name: 'Litouwen', dialCode: '+370', minDigits: 8, maxDigits: 8, example: '612 34567' },
  { code: 'LU', name: 'Luxemburg', dialCode: '+352', minDigits: 9, maxDigits: 9, example: '621 123 456' },
  { code: 'MY', name: 'Maleisië', dialCode: '+60', minDigits: 9, maxDigits: 10, example: '12 345 6789' },
  { code: 'MT', name: 'Malta', dialCode: '+356', minDigits: 8, maxDigits: 8, example: '9912 3456' },
  { code: 'MX', name: 'Mexico', dialCode: '+52', minDigits: 10, maxDigits: 10, example: '55 1234 5678' },
  { code: 'MD', name: 'Moldavië', dialCode: '+373', minDigits: 8, maxDigits: 8, example: '691 23 456' },
  { code: 'MC', name: 'Monaco', dialCode: '+377', minDigits: 8, maxDigits: 9, example: '6 12 34 56 78' },
  { code: 'ME', name: 'Montenegro', dialCode: '+382', minDigits: 8, maxDigits: 8, example: '67 123 456' },
  { code: 'NP', name: 'Nepal', dialCode: '+977', minDigits: 10, maxDigits: 10, example: '984 1234567' },
  { code: 'NZ', name: 'Nieuw-Zeeland', dialCode: '+64', minDigits: 8, maxDigits: 9, example: '21 123 4567' },
  { code: 'NI', name: 'Nicaragua', dialCode: '+505', minDigits: 8, maxDigits: 8, example: '8712 3456' },
  { code: 'NG', name: 'Nigeria', dialCode: '+234', minDigits: 10, maxDigits: 10, example: '802 123 4567' },
  { code: 'NO', name: 'Noorwegen', dialCode: '+47', minDigits: 8, maxDigits: 8, example: '412 34 567' },
  { code: 'OM', name: 'Oman', dialCode: '+968', minDigits: 8, maxDigits: 8, example: '9123 4567' },
  { code: 'PK', name: 'Pakistan', dialCode: '+92', minDigits: 10, maxDigits: 10, example: '300 1234567' },
  { code: 'PA', name: 'Panama', dialCode: '+507', minDigits: 8, maxDigits: 8, example: '6123 4567' },
  { code: 'PY', name: 'Paraguay', dialCode: '+595', minDigits: 9, maxDigits: 9, example: '981 123456' },
  { code: 'PE', name: 'Peru', dialCode: '+51', minDigits: 9, maxDigits: 9, example: '912 345 678' },
  { code: 'PH', name: 'Filipijnen', dialCode: '+63', minDigits: 10, maxDigits: 10, example: '917 123 4567' },
  { code: 'PL', name: 'Polen', dialCode: '+48', minDigits: 9, maxDigits: 9, example: '512 345 678' },
  { code: 'PT', name: 'Portugal', dialCode: '+351', minDigits: 9, maxDigits: 9, example: '912 345 678' },
  { code: 'QA', name: 'Qatar', dialCode: '+974', minDigits: 8, maxDigits: 8, example: '3312 3456' },
  { code: 'RO', name: 'Roemenië', dialCode: '+40', minDigits: 9, maxDigits: 9, example: '712 345 678' },
  { code: 'RU', name: 'Rusland', dialCode: '+7', minDigits: 10, maxDigits: 10, example: '912 345-67-89' },
  { code: 'SA', name: 'Saoedi-Arabië', dialCode: '+966', minDigits: 9, maxDigits: 9, example: '51 234 5678' },
  { code: 'RS', name: 'Servië', dialCode: '+381', minDigits: 8, maxDigits: 9, example: '61 1234567' },
  { code: 'SG', name: 'Singapore', dialCode: '+65', minDigits: 8, maxDigits: 8, example: '8123 4567' },
  { code: 'SK', name: 'Slowakije', dialCode: '+421', minDigits: 9, maxDigits: 9, example: '912 345 678' },
  { code: 'SI', name: 'Slovenië', dialCode: '+386', minDigits: 8, maxDigits: 8, example: '31 234 567' },
  { code: 'ZA', name: 'Zuid-Afrika', dialCode: '+27', minDigits: 9, maxDigits: 9, example: '82 123 4567' },
  { code: 'KR', name: 'Zuid-Korea', dialCode: '+82', minDigits: 9, maxDigits: 10, example: '10 1234 5678' },
  { code: 'SE', name: 'Zweden', dialCode: '+46', minDigits: 9, maxDigits: 9, example: '70 123 45 67' },
  { code: 'CH', name: 'Zwitserland', dialCode: '+41', minDigits: 9, maxDigits: 9, example: '78 123 45 67' },
  { code: 'TW', name: 'Taiwan', dialCode: '+886', minDigits: 9, maxDigits: 9, example: '912 345 678' },
  { code: 'TH', name: 'Thailand', dialCode: '+66', minDigits: 9, maxDigits: 9, example: '81 234 5678' },
  { code: 'TN', name: 'Tunesië', dialCode: '+216', minDigits: 8, maxDigits: 8, example: '21 234 567' },
  { code: 'UA', name: 'Oekraïne', dialCode: '+380', minDigits: 9, maxDigits: 9, example: '50 123 4567' },
  { code: 'AE', name: 'Verenigde Arabische Emiraten', dialCode: '+971', minDigits: 9, maxDigits: 9, example: '50 123 4567' },
  { code: 'UY', name: 'Uruguay', dialCode: '+598', minDigits: 8, maxDigits: 8, example: '99 123 456' },
  { code: 'VE', name: 'Venezuela', dialCode: '+58', minDigits: 10, maxDigits: 10, example: '412 1234567' },
  { code: 'VN', name: 'Vietnam', dialCode: '+84', minDigits: 9, maxDigits: 9, example: '91 234 56 78' },
]

export function validatePhoneNumber(countryCode: string, phoneRaw: string): { valid: boolean; reason?: string; formatted?: string } {
  const digitsOnly = phoneRaw.replace(/\D/g, '')

  const country = ALL_COUNTRIES.find(c => c.code === countryCode) || ALL_COUNTRIES[0]
  const rawDialDigits = country.dialCode.replace(/\D/g, '')

  let localDigits = digitsOnly
  if (localDigits.startsWith(rawDialDigits)) {
    localDigits = localDigits.slice(rawDialDigits.length)
  }

  // In NL wordt vaak 06... ingetypt, de leidende 0 weghalen
  if (countryCode === 'NL' && localDigits.startsWith('0')) {
    localDigits = localDigits.slice(1)
  }

  if (!localDigits) {
    return { valid: false, reason: 'Vul een telefoonnummer in.' }
  }

  if (localDigits.length < country.minDigits || localDigits.length > country.maxDigits) {
    return { 
      valid: false, 
      reason: `Telefoonnummer voor ${country.name} moet tussen ${country.minDigits} en ${country.maxDigits} cijfers bevatten (bijv. ${country.example}).` 
    }
  }

  const fullE164 = `${country.dialCode}${localDigits}`
  return { valid: true, formatted: fullE164 }
}

interface PhoneInputProps {
  countryCode: string
  phoneNumber: string
  onCountryChange: (countryCode: string) => void
  onPhoneChange: (phoneNumber: string) => void
  error?: boolean
}

export default function PhoneInput({
  countryCode,
  phoneNumber,
  onCountryChange,
  onPhoneChange,
  error = false
}: PhoneInputProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const dropdownRef = useRef<HTMLDivElement>(null)

  const currentCountry = ALL_COUNTRIES.find(c => c.code === countryCode) || ALL_COUNTRIES[0]

  // Klik buiten dropdown sluit de lijst
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const filteredCountries = ALL_COUNTRIES.filter(c => 
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.dialCode.includes(searchQuery)
  )

  return (
    <div className="flex gap-2 relative">
      {/* Landen selector met vlag-afbeelding en netnummer */}
      <div className="relative" ref={dropdownRef}>
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={`flex items-center gap-2 bg-slate-50/50 border ${
            error ? 'border-rose-400' : 'border-slate-200'
          } rounded-xl p-3 text-sm font-semibold outline-none hover:bg-slate-100 transition-all h-full min-w-[100px] justify-between`}
        >
          <div className="flex items-center gap-2">
            <img
              src={`https://flagcdn.com/w40/${currentCountry.code.toLowerCase()}.png`}
              alt={currentCountry.name}
              className="w-5 h-3.5 object-cover rounded-[2px] shadow-sm"
            />
            <span className="text-slate-900 font-bold">{currentCountry.dialCode}</span>
          </div>
          <span className="text-slate-400 text-xs ml-1">▼</span>
        </button>

        {/* Custom Popover Dropdown met zoekbalk */}
        {isOpen && (
          <div className="absolute left-0 top-full mt-2 w-72 max-h-72 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 overflow-hidden flex flex-col">
            <div className="p-2 border-b border-slate-100 bg-slate-50/50">
              <input
                type="text"
                placeholder="🔍 Zoek land of netnummer..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white outline-none focus:border-slate-900"
                autoFocus
              />
            </div>
            
            <div className="overflow-y-auto flex-1 divide-y divide-slate-50">
              {filteredCountries.length > 0 ? (
                filteredCountries.map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => {
                      onCountryChange(c.code)
                      setIsOpen(false)
                      setSearchQuery('')
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 text-xs text-left hover:bg-slate-50 transition-all ${
                      c.code === currentCountry.code ? 'bg-slate-100 font-bold' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <img
                        src={`https://flagcdn.com/w40/${c.code.toLowerCase()}.png`}
                        alt={c.name}
                        className="w-5 h-3.5 object-cover rounded-[2px] shadow-sm flex-shrink-0"
                      />
                      <span className="text-slate-900 font-medium truncate max-w-[140px]">{c.name}</span>
                    </div>
                    <span className="text-slate-400 font-semibold ml-2">{c.dialCode}</span>
                  </button>
                ))
              ) : (
                <div className="p-4 text-center text-xs text-slate-400">Geen land gevonden</div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Telefoonnummer invoerveld */}
      <div className="relative flex-1">
        <input
          type="tel"
          value={phoneNumber}
          onChange={(e) => onPhoneChange(e.target.value)}
          placeholder={currentCountry.example}
          className={`w-full border ${
            error ? 'border-rose-400 focus:border-rose-500' : 'border-slate-200 focus:border-slate-900'
          } rounded-xl p-3 text-sm bg-slate-50/50 outline-none transition-all font-medium`}
        />
      </div>
    </div>
  )
}
