'use client'
import { Translated } from '@/components/LanguageProvider'
import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import type { AgendaBooking, AgendaEmployee } from '../agenda/AgendaBoard'
import { salonDay } from '../agenda/agendaDate'
import { bookingService } from '@/services/bookingService'
import { createClient } from '@/lib/supabase/client'
import { WidgetConfig, DEFAULT_WIDGET_LAYOUT, AVAILABLE_WIDGETS } from '@/lib/widgetsConfig'
import { showLiveToast } from '@/components/LiveToast'

export default function DashboardView({ salonId }: { salonId: string }) {
  const [widgets, setWidgets] = useState<WidgetConfig[]>(DEFAULT_WIDGET_LAYOUT)
  const [isEditMode, setIsEditMode] = useState(false)
  const [isCatalogOpen, setIsCatalogOpen] = useState(false)
  const [loading, setLoading] = useState(true)

  const [todayBookings, setTodayBookings] = useState<AgendaBooking[]>([])
  const [employees, setEmployees] = useState<AgendaEmployee[]>([])
  const [topServices, setTopServices] = useState<{ name: string; count: number }[]>([])
  const [noteText, setNoteText] = useState('')
  const [saveMessage, setSaveMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const writes = useRef(Promise.resolve())

  useEffect(() => {
    const db = createClient()
    const controller = new AbortController()
    let version = 0

    async function refresh() {
      const current = ++version
      const [bookings, response] = await Promise.all([
        bookingService.getAllBookings(salonId) as Promise<AgendaBooking[]>,
        fetch('/api/employees?salon_id=' + encodeURIComponent(salonId), { signal: controller.signal, cache: 'no-store' }),
      ])
      const team = await response.json()
      if (!response.ok || !team.success) throw new Error('Team laden mislukt.')
      if (controller.signal.aborted || current !== version) return
      setEmployees(team.employees)
      const today = salonDay(new Date())
      const active = bookings.filter(item => item.status !== 'cancelled')
      setTodayBookings(active.filter(item => salonDay(new Date(item.booking_time)) === today))
      const counts = new Map<string, number>()
      for (const booking of active) {
        for (const name of booking.service_names?.split(' + ') ?? []) {
          if (name) counts.set(name, (counts.get(name) ?? 0) + 1)
        }
      }
      setTopServices(Array.from(counts, ([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count).slice(0, 5))
    }

    async function preferences() {
      const { data, error } = await db.from('dashboard_preferences')
        .select('widgets,note').eq('salon_id', salonId).maybeSingle()
      if (error) throw error
      if (controller.signal.aborted) return
      if (Array.isArray(data?.widgets)) setWidgets(data.widgets)
      setNoteText(data?.note ?? '')
    }

    function onError() { if (!controller.signal.aborted) setFailed(true) }
    Promise.all([preferences(), refresh()]).catch(onError).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    const channel = db.channel('widgets-' + salonId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter: 'salon_id=eq.' + salonId }, change => {
        if (change.eventType === 'INSERT') showLiveToast('Nieuwe afspraak', 'Een klant heeft een afspraak gemaakt', '📅')
        refresh().catch(onError)
      }).subscribe()
    return () => {
      controller.abort()
      void db.removeChannel(channel)
    }
  }, [salonId])

  function persist(patch: { widgets: WidgetConfig[] } | { note: string }) {
    setSaveMessage('Opslaan…')
    writes.current = writes.current.then(async () => {
      const { error } = await createClient().from('dashboard_preferences')
        .upsert({ salon_id: salonId, ...patch }, { onConflict: 'salon_id,user_id' })
      setSaveMessage(error ? 'Opslaan mislukt.' : 'Opgeslagen')
    })
  }

  function saveLayout(updatedWidgets: WidgetConfig[]) {
    setWidgets(updatedWidgets)
    persist({ widgets: updatedWidgets })
  }

  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)

  // Drag & Drop Handlers
  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index)
    e.dataTransfer.effectAllowed = 'move'
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
  }

  const handleDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault()
    if (draggedIndex === null || draggedIndex === dropIndex) return

    const updated = [...widgets]
    const [draggedItem] = updated.splice(draggedIndex, 1)
    updated.splice(dropIndex, 0, draggedItem)

    setDraggedIndex(null)
    saveLayout(updated)
  }

  // Widget verwijderen van dashboard
  const removeWidget = (id: string) => {
    const updated = widgets.filter(w => w.id !== id)
    saveLayout(updated)
  }

  // Nieuwe widget toevoegen uit de catalogus (voorkomt dubbele)
  const addWidgetFromCatalog = (type: string) => {
    // 1. Controleer of deze widget niet al op het dashboard staat
    if (widgets.some(w => w.type === type)) {
      alert('Deze widget staat al op jouw dashboard!')
      return
    }

    const template = AVAILABLE_WIDGETS.find(w => w.type === type)
    if (!template) return

    const newWidget: WidgetConfig = {
      id: `w-${type}`,
      type: template.type,
      title: template.title,
      size: template.size,
      enabled: true
    }

    saveLayout([...widgets, newWidget])
    setIsCatalogOpen(false)
  }

  // Formaat van een widget aanpassen (small <-> medium <-> large)
  const cycleWidgetSize = (id: string) => {
    const sizes: ('small' | 'medium' | 'large' | 'full')[] = ['small', 'medium', 'large', 'full']
    const updated = widgets.map(w => {
      if (w.id === id) {
        const nextIndex = (sizes.indexOf(w.size) + 1) % sizes.length
        return { ...w, size: sizes[nextIndex] }
      }
      return w
    })
    saveLayout(updated)
  }

  const todayRevenue = todayBookings.reduce((sum, b) =>
    b.status !== 'no_show' ? sum + Number(b.total_price ?? 0) : sum, 0)

  if (failed) return <p role="alert" className="p-8"><Translated value={"Het dashboard kon niet worden geladen. Vernieuw de pagina."} /></p>
  if (loading) {
    return (
      <div className="p-20 text-center font-black italic uppercase text-slate-300 animate-pulse">
        <Translated value={"Dashboard laden..."} />
      </div>
    )
  }

  return (
    <main className="p-8 max-w-[1400px] mx-auto min-h-screen">
      
      <span role="status" className="text-xs text-slate-500">{saveMessage}</span>
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-10 gap-4">
        <div>
          <h1 className="text-6xl font-black italic uppercase tracking-tighter leading-none mb-2 text-[var(--text)]">
            <Translated value={"Dashboard"} />
          </h1>
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">
            <Translated value={"Jouw persoonlijke werkruimte & overzicht"} />
          </p>
        </div>

        <div className="flex items-center gap-3">
          {isEditMode && (
            <button
              onClick={() => setIsCatalogOpen(true)}
              className="bg-emerald-500 hover:bg-emerald-600 text-[var(--text)] px-6 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-lg transition-all flex items-center gap-2"
            >
              <span><Translated value={"+ Widget Toevoegen"} /></span>
            </button>
          )}

          <button
            onClick={() => setIsEditMode(!isEditMode)}
            className={`px-6 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all shadow-sm ${
              isEditMode
                ? 'bg-black text-[var(--text)] ring-4 ring-black/10'
                : 'bg-[var(--surface)] text-slate-700 border border-slate-200 hover:border-black'
            }`}
          >
            {isEditMode ? '✨ Voltooi Aanpassen' : '⚙️ Dashboard Aanpassen'}
          </button>
        </div>
      </div>

      {/* DASHBOARD GRID */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-start">
        {widgets.map((widget, index) => {
          // Bepaal de span op basis van de widget size
          let colSpan = 'col-span-1'
          if (widget.size === 'medium') colSpan = 'col-span-1 md:col-span-2'
          if (widget.size === 'large') colSpan = 'col-span-1 md:col-span-2 lg:col-span-3'
          if (widget.size === 'full') colSpan = 'col-span-1 md:col-span-2 lg:col-span-4'

          const isBeingDragged = draggedIndex === index

          return (
            <div
              key={widget.id}
              draggable={isEditMode}
              onDragStart={(e) => handleDragStart(e, index)}
              onDragOver={handleDragOver}
              onDrop={(e) => handleDrop(e, index)}
              className={`${colSpan} bg-[var(--surface)] rounded-[2.5rem] p-7 border border-[var(--line)] shadow-sm transition-all relative group ${
                isEditMode
                  ? 'ring-2 ring-dashed ring-slate-300 hover:ring-black cursor-grab active:cursor-grabbing hover:scale-[1.01]'
                  : ''
              } ${isBeingDragged ? 'opacity-40 border-black ring-2 ring-black' : ''}`}
            >
              {/* EDIT CONTROLS OVERLAY BIJ EDIT MODUS */}
              {isEditMode && (
                <div className="absolute -top-3 right-4 z-20 flex items-center gap-1.5 bg-slate-900 text-[var(--text)] px-3 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest shadow-xl">
                  <span className="text-slate-400 select-none cursor-grab active:cursor-grabbing">
                    <Translated value={"⋮⋮ Slepen"} />
                  </span>
                  <span className="opacity-30">|</span>
                  <button
                    onClick={() => cycleWidgetSize(widget.id)}
                    className="hover:text-emerald-400 px-1"
                    title="Formaat wijzigen"
                  >
                    📐 {widget.size}
                  </button>
                  <span className="opacity-30">|</span>
                  <button
                    onClick={() => removeWidget(widget.id)}
                    className="hover:text-red-400 px-1"
                    title="Verwijder van dashboard"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* WIDGET CONTENT RENDERING */}

              {/* 1. OMZET VANDAAG */}
              {widget.type === 'revenue_today' && (
                <div className="flex flex-col justify-between h-full min-h-[140px]">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">
                    <Translated value={"Omzet Vandaag"} />
                  </span>
                  <div className="my-2">
                    <span className="text-5xl font-black italic tracking-tighter text-[var(--text)]">
                      {todayRevenue.toLocaleString('nl-NL', { style: 'currency', currency: 'EUR' })}
                    </span>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-500 uppercase tracking-widest">
                    <Translated value={"Live bijgewerkt"} />
                  </span>
                </div>
              )}

              {/* 2. AFSPRAKEN VANDAAG COUNT */}
              {widget.type === 'bookings_count' && (
                <div className="flex flex-col justify-between h-full min-h-[140px]">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">
                    <Translated value={"Afspraken Vandaag"} />
                  </span>
                  <div className="my-2 flex items-baseline gap-2">
                    <span className="text-5xl font-black italic tracking-tighter text-[var(--text)]">
                      {todayBookings.length}
                    </span>
                    <span className="text-xs font-black text-slate-400 uppercase"><Translated value={"afspraken"} /></span>
                  </div>
                  <Link
                    href="/admin/agenda"
                    className="text-[10px] font-black text-black hover:underline uppercase tracking-widest"
                  >
                    <Translated value={"Bekijk agenda →"} />
                  </Link>
                </div>
              )}

              {/* 3. SNELLE ACTIES */}
              {widget.type === 'quick_actions' && (
                <div className="flex flex-col h-full">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-4">
                    <Translated value={"Snelle Acties"} />
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    <Link
                      href="/admin/agenda"
                      className="p-4 rounded-2xl bg-[var(--raised)] hover:bg-black hover:text-[var(--text)] transition-all text-left flex flex-col justify-between group/btn"
                    >
                      <span className="text-xl mb-1">📅</span>
                      <span className="text-[10px] font-black uppercase tracking-widest"><Translated value={"Agenda Openen"} /></span>
                    </Link>
                    <Link
                      href="/admin/medewerkers"
                      className="p-4 rounded-2xl bg-[var(--raised)] hover:bg-black hover:text-[var(--text)] transition-all text-left flex flex-col justify-between group/btn"
                    >
                      <span className="text-xl mb-1">👥</span>
                      <span className="text-[10px] font-black uppercase tracking-widest"><Translated value={"Team Beheren"} /></span>
                    </Link>
                    <Link
                      href="/admin/diensten"
                      className="p-4 rounded-2xl bg-[var(--raised)] hover:bg-black hover:text-[var(--text)] transition-all text-left flex flex-col justify-between group/btn"
                    >
                      <span className="text-xl mb-1">✂️</span>
                      <span className="text-[10px] font-black uppercase tracking-widest"><Translated value={"Dienst Toevoegen"} /></span>
                    </Link>
                    <button
                      onClick={() => alert('Snelkoppeling: Maak een nieuwe afspraak aan')}
                      className="p-4 rounded-2xl bg-[var(--raised)] hover:bg-black hover:text-[var(--text)] transition-all text-left flex flex-col justify-between group/btn"
                    >
                      <span className="text-xl mb-1">➕</span>
                      <span className="text-[10px] font-black uppercase tracking-widest"><Translated value={"Nieuwe Boeking"} /></span>
                    </button>
                  </div>
                </div>
              )}

              {/* 4. LIVE AANKOMENDE AFSPRAKEN */}
              {widget.type === 'live_agenda' && (
                <div className="flex flex-col h-full">
                  <div className="flex justify-between items-center mb-4">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">
                      <Translated value={"Aankomende Afspraken Vandaag"} />
                    </span>
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  </div>

                  {todayBookings.length === 0 ? (
                    <p className="text-xs font-bold text-slate-300 italic py-6 text-center">
                      <Translated value={"Geen afspraken gepland voor vandaag."} />
                    </p>
                  ) : (
                    <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                      {todayBookings.slice(0, 5).map(b => (
                        <div
                          key={b.id}
                          className="p-3.5 rounded-2xl bg-[var(--raised)] flex items-center justify-between"
                        >
                          <div className="flex items-center gap-3">
                            <span className="text-sm font-black italic bg-[var(--surface)] px-2.5 py-1 rounded-xl shadow-xs">
                              {new Date(b.booking_time).toLocaleTimeString('nl-NL', {
                                timeZone: 'Europe/Amsterdam', hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </span>
                            <div>
                              <span className="block font-black text-xs uppercase text-[var(--text)]">
                                {b.customer_name}
                              </span>
                              <span className="text-[10px] font-bold text-slate-400">
                                {b.service_names}
                              </span>
                            </div>
                          </div>
                          <span className="text-[10px] font-black uppercase text-slate-400 bg-[var(--surface)] px-2 py-1 rounded-lg">
                            {b.employees?.name || 'Kapper'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 5. TEAM BEZETTING LIVE */}
              {widget.type === 'team_status' && (
                <div className="flex flex-col h-full">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-4">
                    <Translated value={"Teambezetting ("} />{employees.length})
                  </span>
                  {employees.length === 0 ? (
                    <p className="text-xs font-bold text-slate-300 italic py-4"><Translated value={"Geen teamleden gevonden."} /></p>
                  ) : (
                    <div className="space-y-2">
                      {employees.map(emp => (
                        <div
                          key={emp.id}
                          className="flex items-center justify-between p-3 rounded-2xl bg-[var(--raised)]"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-xl bg-[var(--surface)] flex items-center justify-center font-black italic text-xs shadow-xs">
                              {emp.name?.charAt(0).toUpperCase()}
                            </div>
                            <span className="font-black text-xs uppercase italic">{emp.name}</span>
                          </div>
                          <span
                            className={`text-[9px] font-black uppercase px-2.5 py-1 rounded-full ${
                              emp.is_active
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-slate-200 text-slate-500'
                            }`}
                          >
                            {emp.is_active ? 'Aanwezig' : 'Afwezig'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 6. SALON NOTITIEBLOK */}
              {widget.type === 'quick_notes' && (
                <div className="flex flex-col h-full">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-3">
                    <Translated value={"Salon Notitieblok"} />
                  </span>
                  <textarea
                    maxLength={4000}
                    value={noteText}
                    onChange={e => setNoteText(e.target.value)}
                    onBlur={e => persist({ note: e.target.value })}
                    placeholder="Typ hier je notities..."
                    rows={4}
                    className="w-full bg-[var(--raised)] rounded-2xl p-4 text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-black resize-none"
                  />
                  <span className="text-[9px] font-bold text-slate-300 mt-2 text-right">
                    <Translated value={"Wordt opgeslagen als je het tekstvak verlaat"} />
                  </span>
                </div>
              )}

              {/* 7. POPULAIRSTE BEHANDELINGEN */}
              {widget.type === 'top_services' && (
                <div className="flex flex-col h-full">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-4">
                    <Translated value={"Populairste Behandelingen"} />
                  </span>
                  {topServices.length === 0 ? (
                    <p className="text-xs font-bold text-slate-300 italic py-4 text-center">
                      <Translated value={"Nog geen behandelingen geboekt."} />
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {topServices.map((service, rankIndex) => (
                        <div key={service.name} className="p-3 bg-[var(--raised)] rounded-2xl flex justify-between items-center">
                          <span className="font-black text-xs uppercase truncate max-w-[200px]">
                            {service.name}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold text-slate-400">
                              {service.count}<Translated value={"x geboekt"} />
                            </span>
                            <span className={`text-[10px] font-black px-2 py-0.5 rounded-md ${
                              rankIndex === 0 ? 'text-emerald-600 bg-emerald-50' : 'text-slate-500 bg-[var(--surface)]'
                            }`}>
                              #{rankIndex + 1}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

            </div>
          )
        })}
      </div>

      {/* CATALOGUS MODAL OM NIEUWE WIDGETS TOE TE VOOEGEN */}
      {isCatalogOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/60 backdrop-blur-xl">
          <div className="bg-[var(--surface)] w-full max-w-xl rounded-[3rem] p-10 shadow-2xl animate-in fade-in zoom-in duration-300">
            <h2 className="text-4xl font-black italic uppercase tracking-tighter text-[var(--text)] mb-2 text-center">
              <Translated value={"Widget Catalogus"} />
            </h2>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest text-center mb-8">
              <Translated value={"Kies een widget om toe te voegen aan jouw dashboard"} />
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-8 max-h-[60vh] overflow-y-auto p-1">
              {AVAILABLE_WIDGETS.map(item => {
                const isAlreadyAdded = widgets.some(w => w.type === item.type)
                return (
                  <button
                    key={item.type}
                    disabled={isAlreadyAdded}
                    onClick={() => addWidgetFromCatalog(item.type)}
                    className={`p-5 rounded-2xl transition-all text-left flex flex-col justify-between group border ${
                      isAlreadyAdded
                        ? 'bg-slate-100 border-slate-200 opacity-50 cursor-not-allowed'
                        : 'bg-[var(--raised)] border-[var(--line)] hover:border-black hover:bg-black hover:text-[var(--text)]'
                    }`}
                  >
                    <div className="flex justify-between items-start mb-1">
                      <span className="font-black text-sm uppercase italic">{item.title}</span>
                      {isAlreadyAdded && (
                        <span className="text-[8px] font-black uppercase px-2 py-0.5 bg-slate-200 text-slate-600 rounded-full">
                          <Translated value={"Al Actief"} />
                        </span>
                      )}
                    </div>
                    <span className="text-[9px] font-black uppercase opacity-60"><Translated value={"Standaard formaat:"} /> {item.size}</span>
                  </button>
                )
              })}
            </div>

            <button
              onClick={() => setIsCatalogOpen(false)}
              className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all"
            >
              <Translated value={"Sluiten"} />
            </button>
          </div>
        </div>
      )}
    </main>
  )
}
