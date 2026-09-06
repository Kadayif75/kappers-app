'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { WidgetConfig, DEFAULT_WIDGET_LAYOUT, AVAILABLE_WIDGETS } from '@/lib/widgetsConfig'
import { showLiveToast } from '@/components/LiveToast'

export default function DashboardView({ salonId }: { salonId: string }) {
  const [widgets, setWidgets] = useState<WidgetConfig[]>(DEFAULT_WIDGET_LAYOUT)
  const [isEditMode, setIsEditMode] = useState(false)
  const [isCatalogOpen, setIsCatalogOpen] = useState(false)
  const [loading, setLoading] = useState(true)

  // Realtime data states voor widgets
  const [todayBookings, setTodayBookings] = useState<any[]>([])
  const [employees, setEmployees] = useState<any[]>([])
  const [topServices, setTopServices] = useState<{ name: string; count: number }[]>([])
  const [noteText, setNoteText] = useState('')

  const supabase = createClient()

  useEffect(() => {
    if (!salonId) return
    loadDashboardData()

    // Realtime luisteren voor updates op de boekingen (broadcast + postgres_changes)
    const channel = supabase
      .channel('global-app-events')
      .on('broadcast', { event: 'booking_created' }, (payload: any) => {
        const b = payload?.payload
        showLiveToast('Nieuwe afspraak', b?.customer_name ? `${b.customer_name} heeft geboekt` : 'Een nieuwe afspraak is ingepland', '📅')
        loadDashboardData(true)
      })
      .on('broadcast', { event: 'booking_updated' }, () => {
        loadDashboardData(true)
      })
      .on('broadcast', { event: 'booking_deleted' }, () => {
        loadDashboardData(true)
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bookings' },
        (payload: any) => {
          if (payload.eventType === 'INSERT') {
            showLiveToast('Nieuwe afspraak', payload.new?.customer_name ? `${payload.new.customer_name} heeft geboekt` : 'Een klant heeft een afspraak gemaakt', '📅')
          }
          loadDashboardData(true)
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [salonId])

  const loadDashboardData = async (isBackground = false) => {
    if (!isBackground) setLoading(true)
    try {
      // 1. Haal opgeslagen layout op uit localStorage of Database (met fallback naar default)
      const savedLayout = localStorage.getItem(`dashboard_widgets_${salonId}`)
      if (savedLayout) {
        try {
          setWidgets(JSON.parse(savedLayout))
        } catch {
          setWidgets(DEFAULT_WIDGET_LAYOUT)
        }
      }

      // 2. Haal opgeslagen notities op
      const savedNote = localStorage.getItem(`dashboard_note_${salonId}`)
      if (savedNote) setNoteText(savedNote)

      // 3. Haal alle boekingen op via admin API
      const res = await fetch(`/api/bookings?salon_id=${encodeURIComponent(salonId)}`, { cache: 'no-store' })
      const bJson = await res.json()
      const allBookings = bJson.success ? bJson.bookings || [] : []

      // Filter afspraken van vandaag op datum (YYYY-MM-DD)
      const todayStr = new Date().toISOString().split('T')[0]
      const todayList = allBookings.filter((b: any) => {
        if (!b.booking_time) return false
        const bDateStr = new Date(b.booking_time).toISOString().split('T')[0]
        return bDateStr === todayStr
      })

      setTodayBookings(todayList)

      // 4. Haal Populairste Behandelingen op uit alle boekingen
      if (allBookings.length > 0) {
        const counts: Record<string, number> = {}
        allBookings.forEach((b: any) => {
          if (b.service_names) {
            const parts = b.service_names.split('+').map((s: string) => s.trim())
            parts.forEach((name: string) => {
              if (name) {
                counts[name] = (counts[name] || 0) + 1
              }
            })
          }
        })

        const sorted = Object.entries(counts)
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 5)

        setTopServices(sorted)
      } else {
        setTopServices([])
      }

      // 5. Haal medewerkers op via admin API
      const empRes = await fetch(`/api/employees?salon_id=${encodeURIComponent(salonId)}`, { cache: 'no-store' })
      const empJson = await empRes.json()
      setEmployees(empJson.success ? empJson.employees || [] : [])
    } catch (e) {
      console.error('Fout bij laden van dashboard data:', e)
    } finally {
      setLoading(false)
    }
  }

  const saveLayout = (updatedWidgets: WidgetConfig[]) => {
    setWidgets(updatedWidgets)
    localStorage.setItem(`dashboard_widgets_${salonId}`, JSON.stringify(updatedWidgets))
  }

  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)

  // Drag & Drop Handlers
  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index)
    e.dataTransfer.effectAllowed = 'move'
  }

  const handleDragOver = (e: React.DragEvent, index: number) => {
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

  // Positie omhoog/omlaag schuiven
  const moveWidget = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= widgets.length) return

    const updated = [...widgets]
    const temp = updated[index]
    updated[index] = updated[targetIndex]
    updated[targetIndex] = temp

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
      id: `w-${Date.now()}`,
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

  const handleNoteChange = (text: string) => {
    setNoteText(text)
    localStorage.setItem(`dashboard_note_${salonId}`, text)
  }

  // Berekeningen voor omzet en tellingen
  const todayRevenue = todayBookings.reduce((sum, b) => sum + (b.total_price || 0), 0)

  if (loading) {
    return (
      <div className="p-20 text-center font-black italic uppercase text-slate-300 animate-pulse">
        Dashboard laden...
      </div>
    )
  }

  return (
    <main className="p-8 max-w-[1400px] mx-auto min-h-screen">
      
      {/* HEADER MET KUSTOMISATIE BEDIENING */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-10 gap-4">
        <div>
          <h1 className="text-6xl font-black italic uppercase tracking-tighter leading-none mb-2 text-slate-900">
            Dashboard
          </h1>
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">
            Jouw persoonlijke werkruimte & overzicht
          </p>
        </div>

        <div className="flex items-center gap-3">
          {isEditMode && (
            <button
              onClick={() => setIsCatalogOpen(true)}
              className="bg-emerald-500 hover:bg-emerald-600 text-white px-6 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-lg transition-all flex items-center gap-2"
            >
              <span>+ Widget Toevoegen</span>
            </button>
          )}

          <button
            onClick={() => setIsEditMode(!isEditMode)}
            className={`px-6 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all shadow-sm ${
              isEditMode
                ? 'bg-black text-white ring-4 ring-black/10'
                : 'bg-white text-slate-700 border border-slate-200 hover:border-black'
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
              onDragOver={(e) => handleDragOver(e, index)}
              onDrop={(e) => handleDrop(e, index)}
              className={`${colSpan} bg-white rounded-[2.5rem] p-7 border border-slate-100 shadow-sm transition-all relative group ${
                isEditMode
                  ? 'ring-2 ring-dashed ring-slate-300 hover:ring-black cursor-grab active:cursor-grabbing hover:scale-[1.01]'
                  : ''
              } ${isBeingDragged ? 'opacity-40 border-black ring-2 ring-black' : ''}`}
            >
              {/* EDIT CONTROLS OVERLAY BIJ EDIT MODUS */}
              {isEditMode && (
                <div className="absolute -top-3 right-4 z-20 flex items-center gap-1.5 bg-slate-900 text-white px-3 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest shadow-xl">
                  <span className="text-slate-400 select-none cursor-grab active:cursor-grabbing">
                    ⋮⋮ Slepen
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
                    Omzet Vandaag
                  </span>
                  <div className="my-2">
                    <span className="text-5xl font-black italic tracking-tighter text-slate-900">
                      €{todayRevenue}
                    </span>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-500 uppercase tracking-widest">
                    Live bijgewerkt
                  </span>
                </div>
              )}

              {/* 2. AFSPRAKEN VANDAAG COUNT */}
              {widget.type === 'bookings_count' && (
                <div className="flex flex-col justify-between h-full min-h-[140px]">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">
                    Afspraken Vandaag
                  </span>
                  <div className="my-2 flex items-baseline gap-2">
                    <span className="text-5xl font-black italic tracking-tighter text-slate-900">
                      {todayBookings.length}
                    </span>
                    <span className="text-xs font-black text-slate-400 uppercase">klanten</span>
                  </div>
                  <Link
                    href="/admin/agenda"
                    className="text-[10px] font-black text-black hover:underline uppercase tracking-widest"
                  >
                    Bekijk agenda →
                  </Link>
                </div>
              )}

              {/* 3. SNELLE ACTIES */}
              {widget.type === 'quick_actions' && (
                <div className="flex flex-col h-full">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-4">
                    Snelle Acties
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    <Link
                      href="/admin/agenda"
                      className="p-4 rounded-2xl bg-slate-50 hover:bg-black hover:text-white transition-all text-left flex flex-col justify-between group/btn"
                    >
                      <span className="text-xl mb-1">📅</span>
                      <span className="text-[10px] font-black uppercase tracking-widest">Agenda Openen</span>
                    </Link>
                    <Link
                      href="/admin/medewerkers"
                      className="p-4 rounded-2xl bg-slate-50 hover:bg-black hover:text-white transition-all text-left flex flex-col justify-between group/btn"
                    >
                      <span className="text-xl mb-1">👥</span>
                      <span className="text-[10px] font-black uppercase tracking-widest">Team Beheren</span>
                    </Link>
                    <Link
                      href="/admin/diensten"
                      className="p-4 rounded-2xl bg-slate-50 hover:bg-black hover:text-white transition-all text-left flex flex-col justify-between group/btn"
                    >
                      <span className="text-xl mb-1">✂️</span>
                      <span className="text-[10px] font-black uppercase tracking-widest">Dienst Toevoegen</span>
                    </Link>
                    <button
                      onClick={() => alert('Snelkoppeling: Maak een nieuwe afspraak aan')}
                      className="p-4 rounded-2xl bg-slate-50 hover:bg-black hover:text-white transition-all text-left flex flex-col justify-between group/btn"
                    >
                      <span className="text-xl mb-1">➕</span>
                      <span className="text-[10px] font-black uppercase tracking-widest">Nieuwe Boeking</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 4. LIVE AANKOMENDE AFSPRAKEN */}
              {widget.type === 'live_agenda' && (
                <div className="flex flex-col h-full">
                  <div className="flex justify-between items-center mb-4">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">
                      Aankomende Afspraken Vandaag
                    </span>
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  </div>

                  {todayBookings.length === 0 ? (
                    <p className="text-xs font-bold text-slate-300 italic py-6 text-center">
                      Geen afspraken gepland voor vandaag.
                    </p>
                  ) : (
                    <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                      {todayBookings.slice(0, 5).map(b => (
                        <div
                          key={b.id}
                          className="p-3.5 rounded-2xl bg-slate-50 flex items-center justify-between"
                        >
                          <div className="flex items-center gap-3">
                            <span className="text-sm font-black italic bg-white px-2.5 py-1 rounded-xl shadow-xs">
                              {new Date(b.booking_time).toLocaleTimeString('nl-NL', {
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </span>
                            <div>
                              <span className="block font-black text-xs uppercase text-slate-900">
                                {b.customer_name}
                              </span>
                              <span className="text-[10px] font-bold text-slate-400">
                                {b.service_names}
                              </span>
                            </div>
                          </div>
                          <span className="text-[10px] font-black uppercase text-slate-400 bg-white px-2 py-1 rounded-lg">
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
                    Teambezetting ({employees.length})
                  </span>
                  {employees.length === 0 ? (
                    <p className="text-xs font-bold text-slate-300 italic py-4">Geen teamleden gevonden.</p>
                  ) : (
                    <div className="space-y-2">
                      {employees.map(emp => (
                        <div
                          key={emp.id}
                          className="flex items-center justify-between p-3 rounded-2xl bg-slate-50"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-xl bg-white flex items-center justify-center font-black italic text-xs shadow-xs">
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
                    Salon Notitieblok
                  </span>
                  <textarea
                    value={noteText}
                    onChange={e => handleNoteChange(e.target.value)}
                    placeholder="Typ hier snelle herinneringen voor het team..."
                    rows={4}
                    className="w-full bg-slate-50 rounded-2xl p-4 text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-black resize-none"
                  />
                  <span className="text-[9px] font-bold text-slate-300 mt-2 text-right">
                    Slaat automatisch op
                  </span>
                </div>
              )}

              {/* 7. POPULAIRSTE BEHANDELINGEN */}
              {widget.type === 'top_services' && (
                <div className="flex flex-col h-full">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-4">
                    Populairste Behandelingen
                  </span>
                  {topServices.length === 0 ? (
                    <p className="text-xs font-bold text-slate-300 italic py-4 text-center">
                      Nog geen behandelingen geboekt.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {topServices.map((service, rankIndex) => (
                        <div key={service.name} className="p-3 bg-slate-50 rounded-2xl flex justify-between items-center">
                          <span className="font-black text-xs uppercase truncate max-w-[200px]">
                            {service.name}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold text-slate-400">
                              {service.count}x geboekt
                            </span>
                            <span className={`text-[10px] font-black px-2 py-0.5 rounded-md ${
                              rankIndex === 0 ? 'text-emerald-600 bg-emerald-50' : 'text-slate-500 bg-white'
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
          <div className="bg-white w-full max-w-xl rounded-[3rem] p-10 shadow-2xl animate-in fade-in zoom-in duration-300">
            <h2 className="text-4xl font-black italic uppercase tracking-tighter text-slate-900 mb-2 text-center">
              Widget Catalogus
            </h2>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest text-center mb-8">
              Kies een widget om toe te voegen aan jouw dashboard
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
                        : 'bg-slate-50 border-slate-100 hover:border-black hover:bg-black hover:text-white'
                    }`}
                  >
                    <div className="flex justify-between items-start mb-1">
                      <span className="font-black text-sm uppercase italic">{item.title}</span>
                      {isAlreadyAdded && (
                        <span className="text-[8px] font-black uppercase px-2 py-0.5 bg-slate-200 text-slate-600 rounded-full">
                          Al Actief
                        </span>
                      )}
                    </div>
                    <span className="text-[9px] font-black uppercase opacity-60">Standaard formaat: {item.size}</span>
                  </button>
                )
              })}
            </div>

            <button
              onClick={() => setIsCatalogOpen(false)}
              className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all"
            >
              Sluiten
            </button>
          </div>
        </div>
      )}
    </main>
  )
}
