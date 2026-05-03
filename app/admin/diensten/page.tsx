'use client'
import { useEffect, useState } from 'react'
import { serviceService } from '@/services/serviceService'

export default function DienstenPage() {
  const [services, setServices] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isNewService, setIsNewService] = useState(false)
  const [selectedService, setSelectedService] = useState<any>(null)
  
  const [newName, setNewName] = useState('')
  const [tempPrice, setTempPrice] = useState('')
  const [tempDuration, setTempDuration] = useState('')

  useEffect(() => { loadServices() }, [])

  const loadServices = async () => {
    try {
      const data = await serviceService.getAllServices()
      setServices(data || [])
    } catch (e) { console.error(e) }
    finally { setLoading(false) }
  }

  const openCreateModal = () => {
    setIsNewService(true)
    setSelectedService(null)
    setNewName(''); setTempPrice(''); setTempDuration('')
    setIsModalOpen(true)
  }

  const openEditModal = (service: any) => {
    setIsNewService(false)
    setSelectedService(service)
    setNewName(service.name)
    setTempPrice(service.price.toString())
    setTempDuration(service.duration.toString())
    setIsModalOpen(true)
  }

  const handleSave = async () => {
    if (!newName || !tempPrice || !tempDuration) {
      alert("Vul alle velden in aub.")
      return
    }

    try {
      const payload = {
        name: newName,
        price: Number(tempPrice),
        duration: Number(tempDuration)
      }

      if (isNewService) {
        await serviceService.createService(payload)
      } else {
        await serviceService.updateService(selectedService.id, payload)
      }
      
      setIsModalOpen(false)
      loadServices()
    } catch (e: any) {
      alert(`Fout: ${e.message}`)
    }
  }

  const handleDelete = async () => {
    if (!selectedService || !confirm(`Weet je zeker dat je "${selectedService.name}" wilt verwijderen?`)) return
    try {
      await serviceService.deleteService(selectedService.id)
      setIsModalOpen(false)
      loadServices()
    } catch (e) { alert("Verwijderen mislukt.") }
  }

  if (loading) return <div className="p-20 text-center font-black italic uppercase text-slate-400">Laden...</div>

  return (
    <main className="p-8 max-w-[1200px] mx-auto bg-[#F8FAFC] min-h-screen">
      {/* Header behouden van image_fc49bc.png */}
      <div className="flex justify-between items-end mb-16 px-2">
        <div>
          <h1 className="text-7xl font-black italic uppercase tracking-tighter leading-none mb-3 text-black">Diensten</h1>
          <p className="text-[11px] font-black text-slate-400 uppercase tracking-[0.4em]">Beheer je aanbod</p>
        </div>
        <button onClick={openCreateModal} className="bg-black text-white px-10 py-5 rounded-[2rem] font-black text-[11px] uppercase tracking-widest shadow-2xl transition-all hover:scale-105">
          + Nieuwe Dienst
        </button>
      </div>

      {/* Lijst */}
      <div className="grid gap-6">
        {services.map(s => (
          <div key={s.id} className="bg-white p-10 rounded-[3rem] shadow-sm border border-slate-50 flex items-center justify-between">
            <div className="flex items-center gap-8">
              <div className="bg-slate-50 p-5 rounded-[1.5rem] text-3xl">✂️</div>
              <div>
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">Dienstbehandeling</span>
                <span className="text-3xl font-black italic uppercase text-black tracking-tighter">{s.name}</span>
              </div>
            </div>
            <div className="flex gap-16 items-center">
              <span className="text-3xl font-black italic text-black tracking-tighter">€{s.price} • {s.duration} min</span>
              <button onClick={() => openEditModal(s)} className="bg-black text-white px-8 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-emerald-500 transition-all">
                Aanpassen
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Modal - Jouw Design */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/60 backdrop-blur-xl">
          <div className="bg-white w-full max-w-md rounded-[4rem] p-12 shadow-2xl animate-in fade-in zoom-in duration-300">
            <h2 className="text-5xl font-black italic uppercase tracking-tighter text-black mb-10 text-center leading-none">
              {isNewService ? 'Nieuwe Dienst' : selectedService?.name}
            </h2>
            <div className="space-y-6 mb-12">
              <div>
                <label className="text-[11px] font-black text-slate-500 uppercase tracking-widest block mb-3 ml-4">Naam Dienst</label>
                <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} className="w-full bg-slate-100 text-black border-none rounded-[2rem] p-6 text-xl font-black italic outline-none focus:ring-2 focus:ring-black" />
              </div>
              <div>
                <label className="text-[11px] font-black text-slate-500 uppercase tracking-widest block mb-3 ml-4">Prijs (€)</label>
                <input type="number" value={tempPrice} onChange={(e) => setTempPrice(e.target.value)} className="w-full bg-slate-100 text-black border-none rounded-[2rem] p-6 text-3xl font-black italic outline-none focus:ring-2 focus:ring-black" />
              </div>
              <div>
                <label className="text-[11px] font-black text-slate-500 uppercase tracking-widest block mb-3 ml-4">Duur (Minuten)</label>
                <input type="number" value={tempDuration} onChange={(e) => setTempDuration(e.target.value)} className="w-full bg-slate-100 text-black border-none rounded-[2rem] p-6 text-3xl font-black italic outline-none focus:ring-2 focus:ring-black" />
              </div>
            </div>
            <div className="flex flex-col gap-4 text-center">
              <button onClick={handleSave} className="w-full bg-black text-white p-7 rounded-[2rem] font-black text-[13px] uppercase tracking-widest shadow-2xl hover:bg-emerald-600 transition-all">
                {isNewService ? 'Dienst Toevoegen' : 'Opslaan & Bijwerken'}
              </button>
              <button onClick={() => setIsModalOpen(false)} className="w-full text-slate-400 p-2 font-black text-[11px] uppercase tracking-widest hover:text-black">
                Annuleren
              </button>
              {!isNewService && (
                <button onClick={handleDelete} className="mt-6 text-[9px] font-black text-slate-300 hover:text-red-500 uppercase tracking-[0.3em] transition-all">
                  ✕ Dienst permanent verwijderen
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  )
}