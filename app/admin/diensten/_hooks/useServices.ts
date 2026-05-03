import { useState, useEffect } from 'react';
import { serviceService } from '@/services/serviceService';
import { Service, ServicePayload } from '@/lib/types';

export const useServices = () => {
  const [services, setServices] = useState<Service[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchServices = async () => {
    setIsLoading(true);
    try {
      const data = await serviceService.getAllServices();
      setServices(data || []);
    } catch (e) {
      console.error("Fout bij laden:", e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchServices();
  }, []);

  const addService = async (payload: ServicePayload) => {
    await serviceService.createService(payload);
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