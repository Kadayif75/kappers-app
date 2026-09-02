import { useState, useEffect, useCallback } from 'react';
import { serviceService } from '@/services/serviceService';
import { Service, ServicePayload } from '@/lib/types';
import { useAdminSalon } from '@/app/admin/layout'; // Context uit je layout
import { createClient } from '@/lib/supabase/client';
import { showLiveToast } from '@/components/LiveToast';

// Accept optional salonId parameter for flexibility while keeping context fallback
export const useServices = (salonIdParam?: string) => {
  const { salonId: contextSalonId } = useAdminSalon();
  const salonId = salonIdParam || contextSalonId;
  const [services, setServices] = useState<Service[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchServices = useCallback(async () => {
    if (!salonId) return; // Veiligheid: niet laden als er geen ID is
    setIsLoading(true);
    try {
      // We geven het salonId mee aan de service
      const data = await serviceService.getAllServices(salonId); 
      setServices(data || []);
    } catch (e) {
      console.error("Fout bij laden:", e);
    } finally {
      setIsLoading(false);
    }
  }, [salonId]);

  useEffect(() => {
    if (salonId) {
      fetchServices();
    }
  }, [salonId, fetchServices]);

  // Realtime: luister naar wijzigingen in de services tabel
  useEffect(() => {
    if (!salonId) return;

    const supabase = createClient();
    const channel = supabase
      .channel(`services-changes-salon-${salonId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'services', filter: `salon_id=eq.${salonId}` },
        (payload: any) => {
          if (payload.eventType === 'INSERT') {
            showLiveToast('Nieuwe dienst', payload.new?.name ? `"${payload.new.name}" is toegevoegd` : 'Een nieuwe dienst is aangemaakt', '✂️')
          } else if (payload.eventType === 'DELETE') {
            showLiveToast('Dienst verwijderd', 'Een dienst is uit het aanbod verwijderd', '🗑️')
          } else {
            showLiveToast('Dienst bijgewerkt', 'Het dienstenaanbod is gewijzigd', '✏️')
          }
          fetchServices();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [salonId, fetchServices]);

  const addService = async (payload: Omit<ServicePayload, 'salon_id'>) => {
    if (!salonId) return;
    
    // We bouwen exact het object dat serviceService.createService verwacht
    await serviceService.createService({
      name: payload.name,
      price: payload.price,
      duration: payload.duration,
      salon_id: salonId
    } as any); // De 'as any' is een snelle fix als je types streng zijn afgesteld
    
    await fetchServices();
  };

  const updateService = async (id: string, payload: ServicePayload) => {
    await serviceService.updateService(id, payload);
    await fetchServices();
  };

  const removeService = async (id: string) => {
    await serviceService.deleteService(id);
    await fetchServices();
  };

  return {
    services,
    isLoading,
    addService,
    updateService,
    removeService,
    refresh: fetchServices
  };
};