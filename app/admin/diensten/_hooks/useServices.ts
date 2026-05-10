import { useState, useEffect } from 'react';
import { serviceService } from '@/services/serviceService';
import { Service, ServicePayload } from '@/lib/types';
import { createClient } from '@/lib/supabase/client'

// 1. Voeg 'salonId: string' toe als argument
export const useServices = (salonId: string) => {
  const [services, setServices] = useState<Service[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchServices = async () => {
    if (!salonId) return; // Veiligheid: niet laden als er geen ID is
    setIsLoading(true);
    try {
      // 2. We gaan ervan uit dat je serviceService ook een ID kan accepteren
      // Als je serviceService nog geen ID accepteert, moeten we die dadelijk ook even checken
      const data = await serviceService.getAllServices(salonId); 
      setServices(data || []);
    } catch (e) {
      console.error("Fout bij laden:", e);
    } finally {
      setIsLoading(false);
    }
  };

  // 3. Voeg salonId toe aan de dependency array van useEffect
  // Zo ververst de lijst automatisch als je van salon zou wisselen
  useEffect(() => {
    fetchServices();
  }, [salonId]);

  const addService = async (payload: ServicePayload) => {
    // We zorgen dat de salon_id altijd meegegeven wordt aan de database
    await serviceService.createService({ ...payload, salon_id: salonId });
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