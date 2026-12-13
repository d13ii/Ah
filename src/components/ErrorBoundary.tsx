import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message };
  }

  render() {
    if (this.state.hasError) {
      let displayDetail = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed?.error) {
          displayDetail = `${parsed.error} (${parsed.operationType} · ${parsed.path || ''})`;
        }
      } catch {
        // Keep raw message
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-white dark:bg-[#08080A] text-[#09090B] dark:text-white p-6" dir="rtl">
          <div className="max-w-lg w-full border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-[#FAF8F4] dark:bg-[#111115] rounded-xl p-8 text-center space-y-5">
            <div className="w-12 h-12 mx-auto rounded-lg bg-[#D4AF37]/15 text-[#B8860B] dark:text-[#D4AF37] flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold font-display">حدث خطأ غير متوقع في النظام</h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed break-words">
              {displayDetail}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#D4AF37] text-[#09090B] font-semibold text-sm hover:bg-[#E5C158] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              إعادة تحميل التطبيق
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
