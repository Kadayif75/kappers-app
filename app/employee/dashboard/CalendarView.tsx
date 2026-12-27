'use client'
import { Translated } from '@/components/LanguageProvider'

import { useEffect, useState, useRef } from 'react'
import type { Calendar } from '@fullcalendar/core'
import { createClient } from '@/lib/supabase/client'
import { showLiveToast } from '@/components/LiveToast'
import { clock, salonDay, salonMinute } from '@/app/admin/agenda/agendaDate'

interface CalendarViewProps {
  employeeId: string
  slotDuration: number
  startTime: string
  endTime: string
}

function salonTime(instant: Date) {
  return `${salonDay(instant)}T${clock(salonMinute(instant))}:00`
}

export default function CalendarView({ employeeId, slotDuration, startTime, endTime }: CalendarViewProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const localRef = useRef<Calendar | null>(null)
  const [currentTitle, setCurrentTitle] = useState('')
  const [activeView, setActiveView] = useState('timeGridWeek')
  const [loadError, setLoadError] = useState(false)
  const supabase = createClient()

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
        payload => {
          if (payload.eventType === 'INSERT') {
            showLiveToast('Nieuwe afspraak!', payload.new?.customer_name ? `${payload.new.customer_name} staat nu in je agenda` : 'Er is een nieuwe afspraak ingepland', '📅')
          } else if (payload.eventType === 'DELETE' || payload.new.status === 'cancelled') {
            showLiveToast('Afspraak geannuleerd', 'Een afspraak is uit je agenda verwijderd', '🗑️')
          } else {
            showLiveToast('Agenda bijgewerkt', 'Een afspraak is gewijzigd', '✏️')
          }
          localRef.current?.refetchEvents()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [employeeId, supabase])

  // State voor de custom modal
  const [modalData, setModalData] = useState<{ 
    name: string
    notes: string
    serviceNames: string
    totalPrice?: number | null
    totalDuration?: number | null
  } | null>(null)

  useEffect(() => {
    let disposed = false

    Promise.all([
      import('@fullcalendar/core'),
      import('@fullcalendar/timegrid'),
      import('@fullcalendar/daygrid'),
      import('@fullcalendar/interaction'),
      import('@fullcalendar/core/locales/nl')
    ]).then(([core, timeGrid, dayGrid, interaction, nl]) => {
      if (disposed || !containerRef.current) return

      const calendar = new core.Calendar(containerRef.current, {
        plugins: [timeGrid.default, dayGrid.default, interaction.default],
        initialView: 'timeGridWeek',
        events: async ({ startStr, endStr }: { startStr: string; endStr: string }) => {
          // Fetch only the visible dates. The range is padded for the Amsterdam UTC offset.
          const from = Date.parse(startStr.slice(0, 10)) - 86_400_000
          const to = Date.parse(endStr.slice(0, 10)) + 86_400_000
          const { data, error } = await supabase.from('bookings')
            .select('id,booking_time,customer_name,notes,service_names,total_price,total_duration')
            .eq('employee_id', employeeId).neq('status', 'cancelled')
            .gte('booking_time', new Date(from).toISOString()).lt('booking_time', new Date(to).toISOString())
            .order('booking_time')
          if (disposed) return []
          setLoadError(Boolean(error))
          if (error) return []
          return data.map(booking => {
            const start = new Date(booking.booking_time)
            const duration = booking.total_duration || slotDuration
            return {
              id: String(booking.id),
              title: [booking.customer_name, booking.service_names].filter(Boolean).join(' · '),
              start: salonTime(start),
              end: salonTime(new Date(start.getTime() + duration * 60_000)),
              extendedProps: {
                customerName: booking.customer_name,
                serviceNames: booking.service_names,
                notes: booking.notes,
                totalPrice: booking.total_price,
                totalDuration: duration,
              },
            }
          })
        },
        locale: nl.default,
        headerToolbar: false,
        height: 'auto',
        slotMinTime: startTime,
        slotMaxTime: endTime,
        allDaySlot: false,
        slotDuration: { minutes: slotDuration },
        nowIndicator: true,
        slotLabelFormat: {
          hour: '2-digit',
          minute: '2-digit',
          meridiem: false
        },
        datesSet: (info) => {
          setCurrentTitle(info.view.title)
          setActiveView(info.view.type)
        },
        eventClick: (info) => {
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
        eventContent: (eventInfo) => {
          const wrapper = document.createElement('div')
          wrapper.className = 'w-full h-full p-3 bg-[var(--surface)] border border-[var(--line)] rounded-lg flex flex-col justify-center shadow-[0_4px_20px_rgba(0,0,0,0.03)] hover:shadow-[0_4px_25px_rgba(0,0,0,0.06)] transition-all cursor-pointer overflow-hidden border-l-4 border-l-[#e7c8a4]'
          
          const titleEl = document.createElement('div')
          titleEl.className = 'font-semibold text-xs text-[var(--text)] tracking-wide truncate'
          titleEl.innerText = eventInfo.event.title

          const startTime = eventInfo.event.start?.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })
          const endTime = eventInfo.event.end?.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' })

          const timeEl = document.createElement('div')
          timeEl.className = 'text-xs font-bold text-[var(--muted)] mt-0.5 tracking-wider'
          timeEl.innerText = `${startTime} - ${endTime}`

          wrapper.appendChild(titleEl)
          wrapper.appendChild(timeEl)

          return { domNodes: [wrapper] }
        }
      })

      calendar.render()
      localRef.current = calendar

    })

    return () => {
      disposed = true
      localRef.current?.destroy()
      localRef.current = null
    }
  }, [employeeId, startTime, endTime, slotDuration, supabase])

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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[var(--surface)] px-6 py-4 rounded-lg border border-[var(--line)] shadow-[0_4px_30px_rgba(0,0,0,0.02)]">
        <div className="flex items-center gap-2">
          <button onClick={handlePrev} className="w-9 h-9 flex items-center justify-center hover:bg-[var(--raised)] border border-[var(--line)] rounded-lg text-[var(--text)] font-bold transition">‹</button>
          <button onClick={handleToday} className="px-4 h-9 flex items-center justify-center bg-[var(--accent)] hover:bg-[#f1dabf] rounded-md text-[var(--accent-ink)] text-xs font-semibold transition shadow-sm"><Translated value={"Vandaag"} /></button>
          <button onClick={handleNext} className="w-9 h-9 flex items-center justify-center hover:bg-[var(--raised)] border border-[var(--line)] rounded-lg text-[var(--text)] font-bold transition">›</button>
          <span className="text-sm font-semibold text-[var(--text)] ml-3">{currentTitle}</span>
        </div>
        
        <div className="flex bg-[var(--raised)] p-1 rounded-lg border border-[var(--line)]">
          <button onClick={() => handleViewChange('timeGridDay')} className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all ${activeView === 'timeGridDay' ? 'bg-[var(--raised)] text-[var(--text)]' : 'text-[var(--muted)] hover:text-[var(--text)]'}`}><Translated value={"Dag"} /></button>
          <button onClick={() => handleViewChange('timeGridWeek')} className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all ${activeView === 'timeGridWeek' ? 'bg-[var(--raised)] text-[var(--text)]' : 'text-[var(--muted)] hover:text-[var(--text)]'}`}><Translated value={"Week"} /></button>
          <button onClick={() => handleViewChange('dayGridMonth')} className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all ${activeView === 'dayGridMonth' ? 'bg-[var(--raised)] text-[var(--text)]' : 'text-[var(--muted)] hover:text-[var(--text)]'}`}><Translated value={"Maand"} /></button>
        </div>
      </div>

      {loadError && <p role="alert"><Translated value={"Je afspraken konden niet worden geladen."} /></p>}
      <div className="bg-[var(--surface)] p-6 rounded-lg border border-[var(--line)] shadow-[0_4px_40px_rgba(0,0,0,0.02)] w-full overflow-hidden">
        <div ref={containerRef} className="w-full modern-calendar" />
      </div>

      {/* CUSTOM DESIGN POP-UP MODAL */}
      {modalData && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-[9999] p-4 animate-fade-in" onClick={() => setModalData(null)}>
          <div 
            className="bg-[var(--surface)] rounded-lg border border-[var(--line)] shadow-[0_10px_50px_rgba(0,0,0,0.08)] max-w-md w-full p-8 flex flex-col gap-6 border-l-8 border-l-[#e7c8a4] transform transition-all scale-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <span className="text-xs font-semibold text-[var(--muted)] block mb-1">
                <Translated value={"Afspraak Details"} />
              </span>
              <h3 className="text-2xl font-semibold text-[var(--text)] tracking-wide">
                {modalData.name}
              </h3>
            </div>
            
            {/* GESELECTEERDE DIENSTEN */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[var(--muted)]">
                <Translated value={"✂️ Geselecteerde Dienst(en)"} />
              </span>
              <div className="bg-slate-900 text-[var(--text)] p-5 rounded-lg flex flex-col gap-3 shadow-sm">
                <span className="text-sm font-semibold tracking-wide leading-snug">
                  {modalData.serviceNames}
                </span>
                {(modalData.totalPrice != null || modalData.totalDuration != null) && (
                  <div className="flex items-center gap-4 text-[11px] font-bold text-slate-300 pt-2 border-t border-slate-800">
                    {modalData.totalDuration && (
                      <span className="flex items-center gap-1">
                        ⏱️ {modalData.totalDuration} <Translated value={"min"} />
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
              <span className="text-xs font-semibold text-[var(--muted)]">
                <Translated value={"💬 Opmerking van klant"} />
              </span>
              <div className="bg-[var(--raised)] border border-[var(--line)] p-4 rounded-lg">
                <p className="text-sm font-bold text-[var(--text)] leading-relaxed italic">
                  {modalData.notes}
                </p>
              </div>
            </div>

            <button 
              onClick={() => setModalData(null)}
              className="w-full bg-[var(--accent)] hover:bg-[#f1dabf] text-[var(--accent-ink)] py-4 rounded-lg text-xs font-semibold shadow-sm transition active:scale-[0.99]"
            >
              <Translated value={"Sluiten"} />
            </button>
          </div>
        </div>
      )}

      <style jsx global>{`
        .fc {
          --fc-border-color: #202020 !important;
          font-family: inherit;
        }
        .fc-theme-standard td, .fc-theme-standard th {
          border: 1px solid #262626 !important;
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
          color: #aaa !important;
          text-decoration: none !important;
        }

        .fc .fc-timegrid-slot-label-cushion {
          font-size: 11px !important;
          font-weight: 800 !important;
          color: #aaa !important;
        }
        .fc .fc-timegrid-slot {
          height: 64px !important;
        }

        .fc .fc-day-today {
          background-color: transparent !important;
        }
        .fc .fc-col-header-cell.fc-day-today .fc-col-header-cell-cushion {
          color: #e7c8a4 !important;
          font-style: italic;
        }

        .fc .fc-timegrid-now-indicator-line {
          border-color: #e7c8a4 !important;
          border-width: 2px !important;
        }
        .fc .fc-timegrid-now-indicator-arrow {
          border-left-color: #e7c8a4 !important;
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
