import { Service } from '@/lib/types';

export interface WidgetConfig {
  id: string;          // Unieke instantie ID (bijv. 'widget-revenue-1')
  type: string;        // Widget type (bijv. 'revenue_today', 'live_agenda', 'quick_actions')
  title: string;
  size: 'small' | 'medium' | 'large' | 'full'; // Grid grootte
  enabled: boolean;
}

export const AVAILABLE_WIDGETS: Omit<WidgetConfig, 'id' | 'enabled'>[] = [
  {
    type: 'revenue_today',
    title: 'Omzet Vandaag',
    size: 'small',
  },
  {
    type: 'bookings_count',
    title: 'Afspraken Vandaag',
    size: 'small',
  },
  {
    type: 'team_status',
    title: 'Teambezetting Live',
    size: 'medium',
  },
  {
    type: 'live_agenda',
    title: 'Aankomende Afspraken',
    size: 'large',
  },
  {
    type: 'quick_actions',
    title: 'Snelle Acties',
    size: 'medium',
  },
  {
    type: 'quick_notes',
    title: 'Salon Notitieblok',
    size: 'medium',
  },
  {
    type: 'top_services',
    title: 'Populairste Behandelingen',
    size: 'medium',
  }
];

export const DEFAULT_WIDGET_LAYOUT: WidgetConfig[] = [
  { id: 'w-1', type: 'revenue_today', title: 'Omzet Vandaag', size: 'small', enabled: true },
  { id: 'w-2', type: 'bookings_count', title: 'Afspraken Vandaag', size: 'small', enabled: true },
  { id: 'w-3', type: 'quick_actions', title: 'Snelle Acties', size: 'medium', enabled: true },
  { id: 'w-4', type: 'live_agenda', title: 'Aankomende Afspraken', size: 'large', enabled: true },
  { id: 'w-5', type: 'team_status', title: 'Teambezetting Live', size: 'medium', enabled: true },
  { id: 'w-6', type: 'quick_notes', title: 'Salon Notitieblok', size: 'medium', enabled: true },
];
