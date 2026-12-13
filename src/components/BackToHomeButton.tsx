import React from 'react';
import { ArrowRight, Home } from 'lucide-react';

interface BackToHomeButtonProps {
  onBack: () => void;
}

export const BackToHomeButton: React.FC<BackToHomeButtonProps> = ({ onBack }) => {
  return (
    <button
      type="button"
      onClick={onBack}
      className="no-print inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-white dark:bg-[#111115] hover:border-[#D4AF37] text-xs font-bold transition-colors cursor-pointer"
    >
      <ArrowRight className="w-4 h-4 text-[#B8860B] dark:text-[#D4AF37]" />
      <Home className="w-4 h-4 text-[#B8860B] dark:text-[#D4AF37]" />
      <span>رجوع إلى الصفحة الرئيسية</span>
    </button>
  );
};
