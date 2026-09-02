'use client'
import { useEffect, useState, useRef, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { showLiveToast } from '@/components/LiveToast'

interface CalendarViewProps {
  calendarRef?: any
  appointments: any[]
  employeeId?: number | string
}

export default function CalendarView({ calendarRef, appointments: initialAppointments, employeeId }: CalendarViewProps) {
  const [isMounted, setIsMounted] = useState(false)
  const [appointments, setAppointments] = useState<any[]>(initialAppointments)
  const containerRef = useRef<HTMLDivElement>(null)
  const localRef = useRef<any>(null)
  const [currentTitle, setCurrentTitle] = useState('')
  const [activeView, setActiveView] = useState('timeGridWeek')
  const supabase = createClient()

  // Update locale state als props veranderen
  useEffect(() => {
    setAppointments(initialAppointments)
  }, [initialAppointments])

  // Functie om boekingen realtime opnieuw op te halen
  const loadBookings = useCallback(async () => {
    if (!employeeId) return

    try {
      const { data, error } = await supabase
        .from('bookings')
        .select('id, booking_time, customer_name, notes, service_names, total_price, total_duration')
        .eq('employee_id', employeeId)

      if (error) {
        console.error('Fout bij realtime herladen van boekingen:', error.message)
        return
      }

      const formatted = (data || []).map((apt: any) => {
        const startDate = new Date(apt.booking_time)
        const durationMinutes = apt.total_duration || 50
        const endDate = new Date(startDate.getTime() + durationMinutes * 60 * 1000)

        const displayTitle = apt.service_names 
          ? `${apt.customer_name || 'Afspraak'} (${apt.service_names})` 
          : (apt.customer_name || 'Afspraak')

        return {
          id: String(apt.id),
          title: displayTitle,
          start: startDate.toISOString(),
          end: endDate.toISOString(),
          extendedProps: {
            notes: apt.notes,
            customerName: apt.customer_name || 'Klant',
            serviceNames: apt.service_names || 'Geen specifieke diensten vermeld',
            totalPrice: apt.total_price,
            totalDuration: apt.total_duration
          }
        }
      })

      setAppointments(formatted)
    } catch (e) {
      console.error('Fout bij ophalen realtime boekingen:', e)
    }
  }, [employeeId, supabase])

  // Realtime subscription voor de specifieke medewerker
  useEffect(() => {
    if (!employeeId) return

    const channel = supabase
      .channel(`db-changes-employee-${employeeId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'bookings',
          filter: `employee_id=eq.${employeeId}`
        },
        (payload: any) => {
          console.log('Realtime boeking update voor medewerker:', payload)
          if (payload.eventType === 'INSERT') {
            showLiveToast('Nieuwe afspraak!', payload.new?.customer_name ? `${payload.new.customer_name} staat nu in je agenda` : 'Er is een nieuwe afspraak ingepland', '📅')
          } else if (payload.eventType === 'DELETE') {
            showLiveToast('Afspraak geannuleerd', 'Een afspraak is uit je agenda verwijderd', '🗑️')
          } else {
            showLiveToast('Agenda bijgewerkt', 'Een afspraak is gewijzigd', '✏️')
          }
          loadBookings()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [employeeId, loadBookings, supabase])

  // State voor de custom modal
  const [modalData, setModalData] = useState<{ 
    name: string
    notes: string
    serviceNames: string
    totalPrice?: number | null
    totalDuration?: number | null
  } | null>(null)

  useEffect(() => {
    setIsMounted(true)
  }, [])

  useEffect(() => {
    if (!isMounted || !containerRef.current) return

    let calendar: any = null

    Promise.all([
      import('@fullcalendar/core'),
      import('@fullcalendar/timegrid'),
      import('@fullcalendar/daygrid'),
      import('@fullcalendar/interaction'),
      import('@fullcalendar/core/locales/nl')
    ]).then(([core, timeGrid, dayGrid, interaction, nl]) => {
      if (!containerRef.current) return

      calendar = new core.Calendar(containerRef.current, {
        plugins: [timeGrid.default, dayGrid.default, interaction.default],
        initialView: activeView,
        events: appointments,
        locale: nl.default,
        headerToolbar: false,
        height: 'auto',
        slotMinTime: '08:00:00',
        slotMaxTime: '20:00:00',
        allDaySlot: false,
        slotDuration: '00:30:00',
        nowIndicator: true,
        slotLabelFormat: {
          hour: '2-digit',
          minute: '2-digit',
          meridiem: false
        },
        datesSet: (info: any) => {
          setCurrentTitle(info.view.title)
          setActiveView(info.view.type)
        },
        eventClick: (info: any) => {
          const notes = info.event.extendedProps?.notes
          const customerName = info.event.extendedProps?.customerName
          const serviceNames = info.event.extendedProps?.serviceNames
          const totalPrice = info.event.extendedProps?.totalPrice
          const totalDuration = info.event.extendedProps?.totalDuration

          setModalData({ 
            name: customerName || 'Klant', 
            notes: notes || 'Geen opmerking achtergelaten voor deze afspraak.',
            serviceNames: serviceNames || 'Geen specifieke diensten vermeld.',
            totalPrice,
            totalDuration
          })
        },
        eventContent: (eventInfo: any) => {
          const wrapper = document.createElement('div')
          wrapper.className = 'w-full h-full p-3 bg-white border border-slate-100 rounded-2xl flex flex-col justify-center shadow-[0_4px_20px_rgba(0,0,0,0.03)] hover:shadow-[0_4px_25px_rgba(0,0,0,0.06)] transition-all cursor-pointer overflow-hidden border-l-4 border-l-black'
          
          const titleEl = document.createElement('div')
          titleEl.className = 'font-black italic uppercase text-xs text-slate-900 tracking-wide truncate'
          titleEl.innerText = eventInfo.event.title

          const startTime = eventInfo.event.start?.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })
          const endTime = eventInfo.event.end?.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })

          const timeEl = document.createElement('div')
          timeEl.className = 'text-[10px] font-bold text-slate-400 mt-0.5 tracking-wider'
          timeEl.innerText = `${startTime} - ${endTime}`

          wrapper.appendChild(titleEl)
          wrapper.appendChild(timeEl)

          return { domNodes: [wrapper] }
        }
      })

      calendar.render()
      localRef.current = calendar

      if (calendarRef) {
        calendarRef.current = { getApi: () => calendar }
      }
    })

    return () => {
      if (calendar) calendar.destroy()
    }
  }, [isMounted, appointments])

  const handlePrev = () => localRef.current?.prev()
  const handleNext = () => localRef.current?.next()
  const handleToday = () => localRef.current?.today()
  const handleViewChange = (view: string) => {
    setActiveView(view)
    localRef.current?.changeView(view)
  }

  return (
    <div className="w-full flex flex-col gap-6 relative">
      
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white px-6 py-4 rounded-[24px] border border-slate-100 shadow-[0_4px_30px_rgba(0,0,0,0.02)]">
        <div className="flex items-center gap-2">
          <button onClick={handlePrev} className="w-9 h-9 flex items-center justify-center hover:bg-slate-50 border border-slate-200/60 rounded-xl text-slate-900 font-bold transition">‹</button>
          <button onClick={handleToday} className="px-4 h-9 flex items-center justify-center bg-black hover:bg-slate-900 rounded-xl text-white text-xs font-black italic uppercase tracking-wider transition shadow-sm">Vandaag</button>
          <button onClick={handleNext} className="w-9 h-9 flex items-center justify-center hover:bg-slate-50 border border-slate-200/60 rounded-xl text-slate-900 font-bold transition">›</button>
          <span className="text-sm font-black italic uppercase tracking-wider text-slate-900 ml-3">{currentTitle}</span>
        </div>
        
        <div className="flex bg-slate-100/80 p-1 rounded-xl border border-slate-200/20">
          <button onClick={() => handleViewChange('timeGridDay')} className={`px-4 py-1.5 text-xs font-black italic uppercase tracking-wider rounded-lg transition-all ${activeView === 'timeGridDay' ? 'bg-black text-white shadow-sm' : 'text-slate-400 hover:text-slate-900'}`}>Dag</button>
          <button onClick={() => handleViewChange('timeGridWeek')} className={`px-4 py-1.5 text-xs font-black italic uppercase tracking-wider rounded-lg transition-all ${activeView === 'timeGridWeek' ? 'bg-black text-white shadow-sm' : 'text-slate-400 hover:text-slate-900'}`}>Week</button>
          <button onClick={() => handleViewChange('dayGridMonth')} className={`px-4 py-1.5 text-xs font-black italic uppercase tracking-wider rounded-lg transition-all ${activeView === 'dayGridMonth' ? 'bg-black text-white shadow-sm' : 'text-slate-400 hover:text-slate-900'}`}>Maand</button>
        </div>
      </div>

      {/* Full-size Agenda Canvas */}
      <div className="bg-white p-6 rounded-[32px] border border-slate-100 shadow-[0_4px_40px_rgba(0,0,0,0.02)] w-full overflow-hidden">
        <div ref={containerRef} className="w-full modern-calendar" />
      </div>

      {/* CUSTOM DESIGN POP-UP MODAL */}
      {modalData && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-[9999] p-4 animate-fade-in" onClick={() => setModalData(null)}>
          <div 
            className="bg-white rounded-[32px] border border-slate-100 shadow-[0_10px_50px_rgba(0,0,0,0.08)] max-w-md w-full p-8 flex flex-col gap-6 border-l-8 border-l-black transform transition-all scale-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-1">
                Afspraak Details
              </span>
              <h3 className="text-2xl font-black italic uppercase text-slate-900 tracking-wide">
                {modalData.name}
              </h3>
            </div>
            
            {/* GESELECTEERDE DIENSTEN */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                ✂️ Geselecteerde Dienst(en)
              </span>
              <div className="bg-slate-900 text-white p-5 rounded-2xl flex flex-col gap-3 shadow-sm">
                <span className="text-sm font-black italic uppercase tracking-wide leading-snug">
                  {modalData.serviceNames}
                </span>
                {(modalData.totalPrice != null || modalData.totalDuration != null) && (
                  <div className="flex items-center gap-4 text-[11px] font-bold text-slate-300 pt-2 border-t border-slate-800">
                    {modalData.totalDuration && (
                      <span className="flex items-center gap-1">
                        ⏱️ {modalData.totalDuration} min
                      </span>
                    )}
                    {modalData.totalPrice != null && (
                      <span className="flex items-center gap-1">
                        💶 €{modalData.totalPrice}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* OPMERKINGEN */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                💬 Opmerking van klant
              </span>
              <div className="bg-slate-50 border border-slate-100 p-4 rounded-2xl">
                <p className="text-sm font-bold text-slate-700 leading-relaxed italic">
                  "{modalData.notes}"
                </p>
              </div>
            </div>

            <button 
              onClick={() => setModalData(null)}
              className="w-full bg-black hover:bg-slate-900 text-white py-4 rounded-2xl text-xs font-black italic uppercase tracking-wider shadow-sm transition active:scale-[0.99]"
            >
              Sluiten
            </button>
          </div>
        </div>
      )}

      <style jsx global>{`
        .fc {
          --fc-border-color: #f8fafc !important;
          font-family: inherit;
        }
        .fc-theme-standard td, .fc-theme-standard th {
          border: 1px solid #f1f5f9 !important;
        }
        .fc-theme-standard .fc-scrollgrid {
          border: none !important;
        }
        
        .fc .fc-col-header-cell {
          background-color: transparent !important;
          padding: 16px 0 !important;
          border: none !important;
        }
        .fc .fc-col-header-cell-cushion {
          font-size: 12px !important;
          font-weight: 900 !important;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: #94a3b8 !important;
          text-decoration: none !important;
        }

        .fc .fc-timegrid-slot-label-cushion {
          font-size: 11px !important;
          font-weight: 800 !important;
          color: #cbd5e1 !important;
        }
        .fc .fc-timegrid-slot {
          height: 64px !important;
        }

        .fc .fc-day-today {
          background-color: transparent !important;
        }
        .fc .fc-col-header-cell.fc-day-today .fc-col-header-cell-cushion {
          color: #000000 !important;
          font-style: italic;
        }

        .fc .fc-timegrid-now-indicator-line {
          border-color: #000000 !important;
          border-width: 2px !important;
        }
        .fc .fc-timegrid-now-indicator-arrow {
          border-left-color: #000000 !important;
        }

        .fc-timegrid-event-harness > .fc-timegrid-event {
          background: transparent !important;
          border: none !important;
          box-shadow: none !important;
          padding: 0 !important;
          height: 100% !important;
          display: flex !important;
        }
        
        .fc-timegrid-event-harness {
          margin: 0 !important;
          padding: 0 4px !important;
        }
        .fc-v-event {
          border: none !important;
          background: transparent !important;
        }

        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .animate-fade-in {
          animation: fadeIn 0.15s ease-out forwards;
        }
      `}</style>
    </div>
  )
}