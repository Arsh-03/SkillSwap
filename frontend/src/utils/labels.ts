import type { ContractStatus, LanguageCode, ShopStatus } from '../types/api';

export const CATEGORY_LABELS: Record<string, string> = {
  food_stall: 'Food & Darshini',
  kirana: 'Kirana & Grocery',
  tailor: 'Tailor & Alterations',
  bakery: 'Bakery & Sweets',
  pharmacy: 'Pharmacy',
  hardware: 'Hardware & Repair',
};

export const LANGUAGE_LABELS: Record<LanguageCode, { name: string; native: string }> = {
  kn: { name: 'Kannada', native: 'ಕನ್ನಡ' },
  hi: { name: 'Hindi', native: 'हिन्दी' },
  mr: { name: 'Marathi', native: 'मराठी' },
  en: { name: 'English', native: 'English' },
};

export function getCategoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? category.replace(/_/g, ' ');
}

export function getShopStatusBadge(status: ShopStatus): {
  label: string;
  classes: string;
} {
  switch (status) {
    case 'live':
      return {
        label: 'Live & Verified',
        classes: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
      };
    case 'claimed':
      return {
        label: 'Sprint Active',
        classes: 'bg-[#FFF5F7] text-[#FF4D6D] border-[#FECDD3]',
      };
    case 'scaffolded':
    default:
      return {
        label: 'AI Scaffolded',
        classes: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
      };
  }
}

export function getContractStatusBadge(status: ContractStatus): {
  label: string;
  classes: string;
} {
  switch (status) {
    case 'locked':
      return {
        label: 'E-Signed & Locked',
        classes: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
      };
    case 'signed_partial':
      return {
        label: '1/2 Signed',
        classes: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
      };
    case 'drafted':
      return {
        label: 'Contract Drafted',
        classes: 'bg-[#FFF5F7] text-[#FF4D6D] border-[#FECDD3]',
      };
    case 'questioning':
      return {
        label: 'AI Clarifying',
        classes: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
      };
    case 'none':
    default:
      return {
        label: 'Chatting',
        classes: 'bg-[#FFF5F7] text-[#57534E] border-[#FFE4E9]',
      };
  }
}
