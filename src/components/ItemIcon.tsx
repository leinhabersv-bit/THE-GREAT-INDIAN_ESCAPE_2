import type { ItemType } from '../game/types';

export function ItemIcon({ type, size = 20 }: { type: ItemType; size?: number }) {
  switch (type) {
    case 'cake':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 13h16v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-6Z" fill="#F48FB1" stroke="#1E1410" strokeWidth="1.6" />
          <path d="M4 13c0-2 3-3 8-3s8 1 8 3H4Z" fill="#FFF1F5" stroke="#1E1410" strokeWidth="1.5" />
          <circle cx="12" cy="8" r="2.2" fill="#DC2626" stroke="#1E1410" strokeWidth="1.3" />
        </svg>
      );
    case 'money':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="2.5" y="6" width="19" height="12" rx="2" fill="#4CAF50" stroke="#1E1410" strokeWidth="1.6" />
          <circle cx="12" cy="12" r="3.2" fill="#C8E6C9" stroke="#1E1410" strokeWidth="1.4" />
          <path d="M10.8 10.6h2.6M10.8 12h2.2M11.6 10.6c1 0 1.4 1.6 0 2.6l1.6 1.2" stroke="#1B5E20" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );
    case 'grandma_book':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M5 4h11a3 3 0 0 1 3 3v13H7a2 2 0 0 1-2-2V4Z" fill="#E88B23" stroke="#1E1410" strokeWidth="1.6" />
          <path d="M5 17h14v3H7a2 2 0 0 1-2-2v-1Z" fill="#F6ECDA" stroke="#1E1410" strokeWidth="1.4" />
          <path d="M9 8h6M9 11.5h4" stroke="#FFF3D1" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'grandpa_specs':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="7.5" cy="13" r="4" fill="#93C5FD" fillOpacity="0.45" stroke="#E5B84B" strokeWidth="2" />
          <circle cx="16.5" cy="13" r="4" fill="#93C5FD" fillOpacity="0.45" stroke="#E5B84B" strokeWidth="2" />
          <path d="M11.5 13h1" stroke="#E5B84B" strokeWidth="2" />
        </svg>
      );
    case 'house_key':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="8" cy="12" r="4.2" fill="#E5B84B" stroke="#1E1410" strokeWidth="1.6" />
          <circle cx="8" cy="12" r="1.4" fill="#1E1410" />
          <path d="M12.2 12h8.8v3h-2.5v-1.2h-2v1.8h-2V12Z" fill="#E5B84B" stroke="#1E1410" strokeWidth="1.4" />
        </svg>
      );
    case 'balcony_rope':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <ellipse cx="12" cy="12" rx="7" ry="5.5" stroke="#E7D7C1" strokeWidth="3.2" />
          <ellipse cx="12" cy="12" rx="7" ry="5.5" stroke="#8C6A4A" strokeWidth="1.2" strokeDasharray="3 2" />
        </svg>
      );
    case 'report_card':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="4" y="3" width="16" height="18" rx="1.8" fill="#F6ECDA" stroke="#1E1410" strokeWidth="1.6" />
          <path d="M7.5 8h9M7.5 11.5h6" stroke="#785A46" strokeWidth="1.4" strokeLinecap="round" />
          <text x="12" y="18.2" textAnchor="middle" fontSize="6.5" fontWeight="800" fill="#DC2626">23</text>
        </svg>
      );
    case 'red_pen':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 20l4.5-1.2L19.5 7.8a1.8 1.8 0 0 0 0-2.6l-.7-.7a1.8 1.8 0 0 0-2.6 0L5.2 15.5 4 20Z" fill="#DC2626" stroke="#1E1410" strokeWidth="1.5" />
          <path d="M14.5 6.2l3.3 3.3" stroke="#FDE047" strokeWidth="1.5" />
        </svg>
      );
  }
}
