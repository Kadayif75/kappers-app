import { useState, useEffect, useCallback } from 'react';
import { serviceService } from '@/services/serviceService';
import { Service, ServicePayload } from '@/lib/types';
import { useAdminSalon } from '@/app/admin/layout';
import { createClient } from '@/lib/supabase/client';
import { showLiveToast } from '@/components/LiveToast';

export const useServices = (salonIdParam?: string) => {
  const context = useAdminSalon();
  const salonId = salonIdParam || context?.salonId;
  const [services, setServices] = useState<Service[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchServices = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await serviceService.getAllServices(salonId || ''); 
      setServices(data || []);
    } catch (e) {
      console.error("Fout bij laden diensten:", e);
    } finally {
      setIsLoading(false);
    }
  }, [salonId]);

  useEffect(() => {
    fetchServices();
  }, [fetchServices]);

  // Realtime listener voor updates
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`services-changes-${salonId || 'all'}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'services' },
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

  const addService = async (payload: Omit<ServicePayload, 'salon_id'> & { salon_id?: string }) => {
    const targetSalonId = payload.salon_id || salonId || '';
    await serviceService.createService({
      ...payload,
      salon_id: targetSalonId
    });
    await fetchServices();
  };

  const updateService = async (id: string, payload: Partial<ServicePayload>) => {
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