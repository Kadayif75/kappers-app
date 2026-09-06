'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useParams } from 'next/navigation'
import { sendBookingConfirmation } from '@/app/actions/emailActions'
import { bookingService } from '@/services/bookingService'

export default function SalonPage() {
  const { slug } = useParams()
  const [step, setStep] = useState(1)
  const [salon, setSalon] = useState<any>(null)
  const [services, setServices] = useState<any[]>([])
  const [employees, setEmployees] = useState<any[]>([])
  
  // State voor selecties
  const [selectedServices, setSelectedServices] = useState<any[]>([])
  const [selectedEmp, setSelectedEmp] = useState<any>(null)
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0])
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null)
  
  const [availableSlots, setAvailableSlots] = useState<{time: string, isBooked: boolean}[]>([])
  const [customerName, setCustomerName] = useState('')
  const [customerEmail, setCustomerEmail] = useState('')
  const [customerNotes, setCustomerNotes] = useState('') // Opmerkingen-state toegevoegd
  const [isBooking, setIsBooking] = useState(false)
  const [loading, setLoading] = useState(true)

  const supabase = createClient()

  // Berekeningen voor de geselecteerde diensten
  const totalDuration = selectedServices.reduce((acc, s) => acc + s.duration, 0)
  const totalPrice = selectedServices.reduce((acc, s) => acc + s.price, 0)

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true)
      try {
        const res = await fetch(`/api/salons?slug=${encodeURIComponent(slug as string)}`, { cache: 'no-store' })
        const data = await res.json()
        if (res.ok && data.success) {
          setSalon(data.salon)
          setServices(data.services || [])
          setEmployees(data.employees || [])
        }
      } catch (e) {
        console.error('Fout bij ophalen salon gegevens:', e)
      } finally {
        setLoading(false)
      }
    }
    if (slug) {
      fetchData()
    }
  }, [slug])

  useEffect(() => {
    if (selectedEmp && selectedServices.length > 0 && step === 4) {
      fetchAvailableSlots()
    }
  }, [selectedEmp, selectedDate, selectedServices, step])

  const fetchAvailableSlots = async () => {
    const dayOfWeek = new Date(selectedDate).getDay()
    const workingDays = selectedEmp.working_days || []
    if (workingDays.length > 0 && !workingDays.includes(dayOfWeek)) {
      setAvailableSlots([])
      return
    }

    const res = await fetch(`/api/bookings?employee_id=${encodeURIComponent(selectedEmp.id)}`, { cache: 'no-store' })
    const bData = await res.json()
    const allBookings = bData.success ? bData.bookings || [] : []

    const busyMinutes: number[] = []
    
    allBookings.forEach((b: any) => {
      if (b.status !== 'confirmed' || !b.booking_time) return
      
      const bDate = new Date(b.booking_time)
      const bDateStr = bDate.toISOString().split('T')[0]
      if (bDateStr !== selectedDate) return

      const startInMinutes = bDate.getHours() * 60 + bDate.getMinutes()
      const duration = b.total_duration || 30 
      
      for (let i = 0; i < duration; i++) {
        busyMinutes.push(startInMinutes + i)
      }
    })

    const slots = []
    const [startH, startM] = (selectedEmp.start_time || '09:00').split(':').map(Number)
    const [endH, endM] = (selectedEmp.end_time || '18:00').split(':').map(Number)
    
    let currentInMinutes = startH * 60 + startM
    const endInMinutes = endH * 60 + endM

    while (currentInMinutes + totalDuration <= endInMinutes) {
      let isOverlap = false
      for (let i = 0; i < totalDuration; i++) {
        if (busyMinutes.includes(currentInMinutes + i)) {
          isOverlap = true
          break
        }
      }

      const h = Math.floor(currentInMinutes / 60)
      const m = currentInMinutes % 60
      const timeString = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`

      if (!isOverlap) {
        slots.push({ time: timeString, isBooked: false })
      }
      
      currentInMinutes += 15 
    }
    setAvailableSlots(slots)
  }

  const toggleService = (service: any) => {
    const exists = selectedServices.find(s => s.id === service.id)
    if (exists) {
      setSelectedServices(selectedServices.filter(s => s.id !== service.id))
    } else {
      setSelectedServices([...selectedServices, service])
    }
  }

  const confirmBooking = async () => {
    if (!customerName || !customerEmail) return alert('Vul je gegevens in.')
    if (!selectedSlot) return alert('Kies een tijdstip.')
    
    setIsBooking(true)
    
    const [hours, minutes] = selectedSlot.split(':').map(Number)
    const bookingDate = new Date(selectedDate)
    bookingDate.setHours(hours, minutes, 0, 0)

    const serviceNamesString = selectedServices.map(s => s.name).join(' + ')

    try {
      const newBooking = await bookingService.createBooking({
        salon_id: salon.id, 
        employee_id: selectedEmp.id,
        customer_name: customerName, 
        customer_email: customerEmail,
        booking_time: bookingDate.toISOString(),
        status: 'confirmed',
        service_names: serviceNamesString,
        total_price: totalPrice,
        total_duration: totalDuration,
        notes: customerNotes // Meegestuurd naar database
      })

      if (newBooking && newBooking.id) {
        await sendBookingConfirmation({
          to: customerEmail,
          customerName: customerName,
          serviceName: serviceNamesString,
          employeeName: selectedEmp.name,
          bookingTime: bookingDate.toISOString(),
          bookingId: newBooking.id,
          notes: customerNotes,
        })
        
        setStep(6)
      } else {
        alert('Er ging iets mis bij het genereren van de boeking.')
      }
    } catch (error: any) {
      console.error('Boekingsfout:', error)
      alert('Fout bij het boeken: ' + error.message)
    } finally {
      setIsBooking(false)
    }
  }

  if (loading) return <div className="flex min-h-screen items-center justify-center font-black uppercase text-xs tracking-widest">Laden...</div>

  return (
    <main className="min-h-screen bg-white p-4 md:p-12 text-slate-900 font-sans">
      <div className="max-w-xl mx-auto">
        
        {step < 6 && (
          <div className="flex justify-between mb-12 gap-1">
            {[1, 2, 3, 4, 5].map((s) => (
              <div key={s} className={`h-1 flex-1 rounded-full transition-all duration-500 ${step >= s ? 'bg-black' : 'bg-slate-100'}`} />
            ))}
          </div>
        )}

        {/* STAP 1: SERVICES */}
        {step === 1 && (
          <div className="animate-in fade-in slide-in-from-bottom-4">
            <h1 className="text-4xl font-black mb-2 uppercase italic tracking-tighter text-left">Services</h1>
            <p className="text-slate-400 mb-8 font-bold text-[10px] uppercase tracking-widest text-left">Selecteer je behandelingen</p>
            <div className="grid gap-3">
              {services.map((s) => {
                const isSelected = selectedServices.find(serv => serv.id === s.id)
                return (
                  <button key={s.id} onClick={() => toggleService(s)} className={`p-6 rounded-[2rem] border-2 transition-all flex justify-between items-center ${isSelected ? 'bg-black text-white border-black shadow-xl scale-[1.02]' : 'bg-slate-50 border-slate-50 hover:border-slate-200'}`}>
                    <div className="text-left">
                      <span className="block font-black text-xl uppercase italic tracking-tight">{s.name}</span>
                      <span className="text-[10px] font-black opacity-50 uppercase tracking-widest">{s.duration} MIN</span>
                    </div>
                    <span className="font-black text-xl leading-none">€{s.price}</span>
                  </button>
                )
              })}
            </div>
            {selectedServices.length > 0 && (
              <button onClick={() => setStep(2)} className="w-full bg-black text-white p-7 rounded-[2.5rem] font-black mt-8 uppercase tracking-widest text-[10px] shadow-2xl">
                Volgende ({totalDuration} min • €{totalPrice})
              </button>
            )}
          </div>
        )}

        {/* STAP 2: SPECIALIST */}
        {step === 2 && (
          <div className="animate-in fade-in slide-in-from-bottom-4">
            <button onClick={() => setStep(1)} className="text-[10px] font-black text-slate-300 mb-4 uppercase tracking-widest text-left block">← Terug</button>
            <h1 className="text-4xl font-black mb-8 uppercase italic tracking-tighter text-left">Specialist</h1>
            <div className="grid gap-3">
              {employees.map((emp) => (
                <button key={emp.id} onClick={() => { setSelectedEmp(emp); setStep(3); }} className="p-6 rounded-[2rem] bg-slate-50 border-2 border-slate-50 hover:border-black flex items-center gap-6 transition-all text-left">
                  <div className="w-16 h-16 rounded-full bg-white flex items-center justify-center text-3xl shadow-inner">{emp.avatar_emoji || '👤'}</div>
                  <div>
                    <span className="block font-black text-xl uppercase italic">{emp.name}</span>
                    <span className="text-[10px] uppercase tracking-widest text-slate-400 font-black">Professional</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* STAP 3: DATUM */}
        {step === 3 && (
          <div className="animate-in fade-in slide-in-from-bottom-4">
            <button onClick={() => setStep(2)} className="text-[10px] font-black text-slate-300 mb-4 uppercase tracking-widest text-left block">← Terug</button>
            <h1 className="text-4xl font-black mb-8 uppercase italic tracking-tighter text-left">Datum</h1>
            <div className="flex gap-3 overflow-x-auto pb-6 no-scrollbar">
              {Array.from({ length: 14 }, (_, i) => {
                const d = new Date(); d.setDate(d.getDate() + i)
                const dateString = d.toISOString().split('T')[0]
                const isSelected = selectedDate === dateString
                const dayOfWeek = d.getDay()
                const isOffDay = selectedEmp?.working_days && !selectedEmp.working_days.includes(dayOfWeek)
                return (
                  <button key={dateString} disabled={isOffDay} onClick={() => setSelectedDate(dateString)} className={`flex-shrink-0 w-20 h-28 rounded-[2rem] flex flex-col items-center justify-center transition-all ${isOffDay ? 'opacity-20 grayscale cursor-not-allowed' : isSelected ? 'bg-black text-white shadow-xl scale-105' : 'bg-slate-50 text-slate-400'}`}>
                    <span className="text-[10px] uppercase font-black mb-2 opacity-60">{d.toLocaleDateString('nl-NL', { weekday: 'short' })}</span>
                    <span className="text-2xl font-black tracking-tighter">{d.getDate()}</span>
                  </button>
                )
              })}
            </div>
            <button 
              onClick={() => {
                fetchAvailableSlots()
                setStep(4)
              }} 
              className="w-full bg-black text-white p-7 rounded-[2.5rem] font-black mt-8 uppercase tracking-widest text-[10px]"
            >
              Tijden laden
            </button>
          </div>
        )}

        {/* STAP 4: TIJDSTIP */}
        {step === 4 && (
          <div className="animate-in fade-in slide-in-from-bottom-4">
            <button onClick={() => setStep(3)} className="text-[10px] font-black text-slate-300 mb-4 uppercase tracking-widest text-left block">← Terug</button>
            <h1 className="text-4xl font-black mb-2 uppercase italic tracking-tighter text-left">Tijd</h1>
            <p className="text-slate-400 mb-8 font-bold text-[10px] uppercase tracking-widest italic text-left">{totalDuration} min vrij nodig</p>
            <div className="grid grid-cols-3 gap-3">
              {availableSlots.map((slot) => {
                const isSelected = selectedSlot === slot.time
                return (
                  <button 
                    key={slot.time} 
                    onClick={() => { setSelectedSlot(slot.time); setStep(5); }} 
                    className={`py-5 rounded-[1.5rem] font-black text-sm border-2 transition-all shadow-sm ${
                      isSelected 
                        ? 'bg-black text-white border-black scale-105 shadow-md' 
                        : 'bg-white border-slate-100 hover:border-black text-slate-900'
                    }`}
                  >
                    {slot.time}
                  </button>
                )
              })}
            </div>
            {availableSlots.length === 0 && <p className="text-center p-12 text-slate-300 italic">Geen plek beschikbaar voor deze duur.</p>}
          </div>
        )}

        {/* STAP 5: GEGEVENS & CHECKOUT */}
        {step === 5 && (
          <div className="animate-in fade-in slide-in-from-bottom-4">
             <button onClick={() => setStep(4)} className="text-[10px] font-black text-slate-300 mb-4 uppercase tracking-widest text-left block">← Terug</button>
             <h1 className="text-4xl font-black mb-8 italic uppercase tracking-tighter text-center">Checkout</h1>
             <div className="bg-slate-50 p-8 rounded-[3rem] mb-8 border border-slate-100 text-[10px] font-black uppercase tracking-widest">
                <div className="flex justify-between mb-4 border-b pb-4"><span>Service</span><span className="text-right max-w-[150px]">{selectedServices.map(s => s.name).join(' + ')}</span></div>
                <div className="flex justify-between mb-4 border-b pb-4"><span>Kapper</span><span>{selectedEmp.name}</span></div>
                <div className="flex justify-between text-black text-lg"><span>Totaal</span><span>€{totalPrice}</span></div>
             </div>
             <div className="space-y-4">
                <input type="text" placeholder="Naam" value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="w-full p-6 rounded-[2rem] bg-slate-50 border-none font-bold focus:ring-2 focus:ring-black outline-none transition-all" />
                <input type="email" placeholder="E-mail" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} className="w-full p-6 rounded-[2rem] bg-slate-50 border-none font-bold focus:ring-2 focus:ring-black outline-none transition-all" />
                
                {/* Opmerkingenveld toegevoegd */}
                <textarea 
                  placeholder="Eventuele opmerkingen (optioneel)" 
                  value={customerNotes} 
                  onChange={(e) => setCustomerNotes(e.target.value)} 
                  rows={3}
                  className="w-full p-6 rounded-[2rem] bg-slate-50 border-none font-bold focus:ring-2 focus:ring-black outline-none transition-all resize-none" 
                />
                
                <button onClick={confirmBooking} disabled={isBooking} className="w-full bg-black text-white p-7 rounded-[2.5rem] font-black uppercase tracking-widest text-[10px] shadow-2xl mt-4">{isBooking ? 'Verwerken...' : 'Nu Boeken'}</button>
             </div>
          </div>
        )}

        {/* STAP 6: SUCCES */}
        {step === 6 && (
          <div className="text-center pt-16 animate-in zoom-in-95 duration-700">
            <div className="w-24 h-24 bg-black text-white rounded-full flex items-center justify-center text-4xl mx-auto mb-8 shadow-2xl">✓</div>
            <h1 className="text-5xl font-black mb-4 uppercase italic tracking-tighter">Geboekt!</h1>
            <p className="text-slate-400 font-medium mb-12 italic">Bedankt {customerName}, we zien je dan!</p>
            <button onClick={() => window.location.href = '/'} className="bg-white border-2 border-black px-12 py-5 rounded-full font-black text-[10px] uppercase tracking-widest hover:bg-black hover:text-white transition-all shadow-md">Sluiten</button>
          </div>
        )}

      </div>
    </main>
  )
}